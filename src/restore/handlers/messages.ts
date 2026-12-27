import { EmbedBuilder, type Webhook } from 'discord.js';
import { JsonStorage } from '../../storage/JsonStorage.js';
import type { MessageBackupData } from '../../types/backup.js';
import { messagesChunkSchema, messagesIndexSchema } from '../../utils/schemas.js';
import { truncateText, withRetry } from '../../utils/helpers.js';
import { createEmptyReportCounts, type RestoreCategoryHandler, type RestoreContext } from './types.js';

function isHttpUrl(value: string | null | undefined): value is string {
  return typeof value === 'string' && (value.startsWith('http://') || value.startsWith('https://'));
}

function sanitizeWebhookUsername(authorTag: string): string {
  const cleaned = authorTag.replace(/discord/gi, 'd_scord').replace(/clyde/gi, 'c_yde').trim();
  if (cleaned.length < 1) return 'Restored User';
  return truncateText(cleaned, 80);
}

function buildRestoredEmbeds(rawEmbeds: MessageBackupData['embeds']): EmbedBuilder[] {
  const result: EmbedBuilder[] = [];
  for (const raw of rawEmbeds.slice(0, 10)) {
    const embed = new EmbedBuilder();
    let hasContent = false;

    if (raw.title) {
      embed.setTitle(truncateText(raw.title, 256));
      hasContent = true;
    }
    if (raw.description) {
      embed.setDescription(truncateText(raw.description, 4096));
      hasContent = true;
    }
    if (isHttpUrl(raw.url)) {
      embed.setURL(raw.url);
    }
    if (typeof raw.color === 'number' && Number.isFinite(raw.color)) {
      embed.setColor(raw.color);
    }
    if (raw.timestamp) {
      const ts = new Date(raw.timestamp);
      if (!Number.isNaN(ts.getTime())) {
        embed.setTimestamp(ts);
      }
    }
    if (raw.author?.name) {
      embed.setAuthor({
        name: truncateText(raw.author.name, 256),
        ...(isHttpUrl(raw.author.url) ? { url: raw.author.url } : {}),
        ...(isHttpUrl(raw.author.iconUrl) ? { iconURL: raw.author.iconUrl } : {}),
      });
      hasContent = true;
    }
    if (raw.footer?.text) {
      embed.setFooter({
        text: truncateText(raw.footer.text, 2048),
        ...(isHttpUrl(raw.footer.iconUrl) ? { iconURL: raw.footer.iconUrl } : {}),
      });
      hasContent = true;
    }
    if (isHttpUrl(raw.imageUrl)) {
      embed.setImage(raw.imageUrl);
      hasContent = true;
    }
    if (isHttpUrl(raw.thumbnailUrl)) {
      embed.setThumbnail(raw.thumbnailUrl);
      hasContent = true;
    }
    if (raw.fields.length > 0) {
      embed.addFields(
        raw.fields.slice(0, 25).map((f) => ({
          name: truncateText(f.name || '\u200b', 256),
          value: truncateText(f.value || '\u200b', 1024),
          inline: Boolean(f.inline),
        })),
      );
      hasContent = true;
    }

    if (hasContent) {
      result.push(embed);
    }
  }
  return result;
}

function formatAttachments(attachments: MessageBackupData['attachments']): string {
  return attachments
    .map((a) => (isHttpUrl(a.url) ? `📎 [${a.name}](${a.url})` : `📎 ${a.name}`))
    .join('\n');
}

export class MessagesRestoreHandler implements RestoreCategoryHandler {
  public readonly category = 'messages' as const;
  public readonly order = 80;

  public async execute(ctx: RestoreContext) {
    const report = createEmptyReportCounts();

    if (!ctx.restoreMessages) {
      report.warnings.push('Message restoration was disabled by user option.');
      return report;
    }

    const index = await JsonStorage.readJson(
      ctx.backupDir,
      'messages/index.json',
      messagesIndexSchema,
    );

    // In merge mode when channels handler ran, only replay messages into newly recreated channels
    // so existing channels do not get flooded with duplicate history.
    const onlyRecreatedChannels = ctx.mode === 'merge' && ctx.channelsHandlerRan;
    if (onlyRecreatedChannels && ctx.createdChannelIds.size === 0) {
      report.warnings.push(
        'No deleted channels were recreated; skipped message replay to avoid duplicating existing channel history.',
      );
      return report;
    }

    const guildChannels = await withRetry(() => ctx.guild.channels.fetch());

    for (const chManifest of index.channels) {
      if (onlyRecreatedChannels && !ctx.createdChannelIds.has(chManifest.channelId)) {
        continue;
      }

      const mappedChannelId =
        ctx.idMaps.channels.get(chManifest.channelId) ?? chManifest.channelId;
      const targetChannel =
        guildChannels.get(mappedChannelId) ??
        guildChannels.find((c) => c && c.name === chManifest.channelName && c.isTextBased());

      if (!targetChannel || !targetChannel.isTextBased() || !('send' in targetChannel)) {
        report.skipped += chManifest.messageCount;
        report.warnings.push(
          `Skipped messages for #${chManifest.channelName}: target channel not found`,
        );
        continue;
      }

      let webhook: Webhook | null = null;
      if ('createWebhook' in targetChannel && typeof targetChannel.createWebhook === 'function') {
        try {
          webhook = await targetChannel.createWebhook({
            name: 'Backup Restore',
            reason: 'Temporary webhook for restoring channel messages',
          });
        } catch {
          webhook = null;
        }
      }

      let sentForChannel = 0;
      try {
        for (const chunkFile of chManifest.chunkFiles) {
          if (sentForChannel >= ctx.maxMessagesPerChannel) {
            break;
          }
          const msgs = await JsonStorage.readJson(
            ctx.backupDir,
            chunkFile,
            messagesChunkSchema,
          );

          for (const msg of msgs) {
            if (sentForChannel >= ctx.maxMessagesPerChannel) {
              report.skipped += 1;
              continue;
            }

            const embeds = buildRestoredEmbeds(msg.embeds);
            const textBody = msg.content.trim();
            const attachmentBody = msg.attachments.length > 0 ? formatAttachments(msg.attachments) : '';
            const stickerBody =
              msg.stickers.length > 0
                ? msg.stickers.map((s) => `🏷️ ${s.name}`).join(' ')
                : '';

            const bodyParts = [textBody, attachmentBody, stickerBody].filter((p) => p.length > 0);

            if (bodyParts.length === 0 && embeds.length === 0) {
              report.skipped += 1;
              continue;
            }

            report.attempted += 1;
            const dateLabel = new Date(msg.createdTimestamp)
              .toISOString()
              .replace('T', ' ')
              .slice(0, 16);

            try {
              if (webhook) {
                const webhookContent = bodyParts.length > 0
                  ? truncateText(bodyParts.join('\n'), 2000)
                  : undefined;
                await withRetry(() =>
                  webhook!.send({
                    username: sanitizeWebhookUsername(msg.authorTag),
                    ...(webhookContent ? { content: webhookContent } : {}),
                    ...(embeds.length > 0 ? { embeds } : {}),
                    allowedMentions: { parse: [] },
                  }),
                );
              } else {
                const fallbackHeader = `**${msg.authorTag}** · \`${dateLabel} UTC\``;
                const fallbackContent = truncateText(
                  [fallbackHeader, ...bodyParts].join('\n'),
                  2000,
                );
                await withRetry(() =>
                  targetChannel.send({
                    content: fallbackContent,
                    ...(embeds.length > 0 ? { embeds } : {}),
                    allowedMentions: { parse: [] },
                  }),
                );
              }
              report.succeeded += 1;
              sentForChannel += 1;
            } catch (err) {
              report.failed += 1;
              report.errors.push(
                `Failed to send message in #${chManifest.channelName}: ${err instanceof Error ? err.message : String(err)}`,
              );
            }
          }
        }
      } finally {
        if (webhook) {
          await webhook.delete('Finished restoring channel messages').catch(() => undefined);
        }
      }
    }

    report.warnings.push(
      'Messages were re-sent with original author attribution (original Discord message IDs/timestamps cannot be preserved).',
    );

    return report;
  }
}
