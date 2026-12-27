import { PermissionsBitField, type Message, type TextBasedChannel } from 'discord.js';
import { MESSAGE_CHUNK_SIZE, MESSAGE_FETCH_BATCH_SIZE } from '../../config/constants.js';
import { JsonStorage } from '../../storage/JsonStorage.js';
import type {
  MessageBackupData,
  MessageChannelManifest,
  MessagesIndexData,
} from '../../types/backup.js';
import { chunkArray, withRetry } from '../../utils/helpers.js';
import type { BackupCategoryHandler, BackupContext } from './types.js';

export function serializeMessage(msg: Message, threadId: string | null = null): MessageBackupData {
  return {
    id: msg.id,
    channelId: msg.channelId,
    threadId,
    authorId: msg.author.id,
    authorTag: msg.author.tag,
    authorIsBot: Boolean(msg.author.bot),
    content: msg.content ?? '',
    createdTimestamp: msg.createdTimestamp,
    editedTimestamp: msg.editedTimestamp ?? null,
    pinned: Boolean(msg.pinned),
    tts: Boolean(msg.tts),
    embeds: msg.embeds.map((e) => ({
      title: e.title ?? null,
      description: e.description ?? null,
      url: e.url ?? null,
      color: e.color ?? null,
      timestamp: e.timestamp ?? null,
      fields: (e.fields ?? []).map((f) => ({
        name: f.name,
        value: f.value,
        inline: Boolean(f.inline),
      })),
      footer: e.footer
        ? { text: e.footer.text, iconUrl: e.footer.iconURL ?? null }
        : null,
      author: e.author
        ? {
            name: e.author.name,
            url: e.author.url ?? null,
            iconUrl: e.author.iconURL ?? null,
          }
        : null,
      imageUrl: e.image?.url ?? null,
      thumbnailUrl: e.thumbnail?.url ?? null,
    })),
    attachments: [...msg.attachments.values()].map((a) => ({
      id: a.id,
      name: a.name,
      url: a.url,
      contentType: a.contentType ?? null,
      size: a.size,
      spoiler: Boolean(a.spoiler),
    })),
    stickers: [...msg.stickers.values()].map((s) => ({
      id: s.id,
      name: s.name,
      format: s.format,
    })),
    components: (msg.components ?? []).map((row) => ({
      type: row.type,
      componentCount: 'components' in row && Array.isArray(row.components)
        ? row.components.length
        : 0,
    })),
    reference: msg.reference
      ? {
          channelId: msg.reference.channelId,
          guildId: msg.reference.guildId ?? null,
          messageId: msg.reference.messageId ?? null,
        }
      : null,
  };
}

export async function fetchBoundedMessages(
  channel: TextBasedChannel,
  options: {
    limit: number;
    afterTimestamp: number | null;
    beforeTimestamp: number | null;
  },
): Promise<MessageBackupData[]> {
  const collected: MessageBackupData[] = [];
  let beforeId: string | undefined;

  while (collected.length < options.limit) {
    const remaining = options.limit - collected.length;
    const batchSize = Math.min(MESSAGE_FETCH_BATCH_SIZE, remaining);
    const batch = await withRetry(() =>
      channel.messages.fetch({
        limit: batchSize,
        ...(beforeId ? { before: beforeId } : {}),
      }),
    );

    if (!batch || batch.size === 0) {
      break;
    }

    const sorted = [...batch.values()].sort(
      (a, b) => b.createdTimestamp - a.createdTimestamp,
    );

    let stopEarly = false;
    for (const msg of sorted) {
      if (
        options.beforeTimestamp !== null &&
        msg.createdTimestamp > options.beforeTimestamp
      ) {
        continue;
      }
      if (
        options.afterTimestamp !== null &&
        msg.createdTimestamp < options.afterTimestamp
      ) {
        stopEarly = true;
        break;
      }
      collected.push(serializeMessage(msg, null));
      if (collected.length >= options.limit) {
        break;
      }
    }

    if (stopEarly || batch.size < batchSize) {
      break;
    }

    beforeId = sorted[sorted.length - 1]?.id;
    if (!beforeId) {
      break;
    }
  }

  return collected.reverse();
}

export class MessagesBackupHandler implements BackupCategoryHandler {
  public readonly category = 'messages' as const;
  public readonly order = 70;

  public async execute(ctx: BackupContext) {
    const fetchedChannels = await withRetry(() => ctx.guild.channels.fetch());
    const me = ctx.guild.members.me;
    const filesWritten: string[] = [];
    const warnings: string[] = [];
    const channelManifests: MessageChannelManifest[] = [];
    let totalMessages = 0;

    const filterIds = ctx.messageOptions.channelIds
      ? new Set(ctx.messageOptions.channelIds)
      : null;

    for (const ch of fetchedChannels.values()) {
      if (!ch || ch.isThread() || !ch.isTextBased()) continue;
      if (filterIds && !filterIds.has(ch.id)) continue;

      if (me && 'permissionsFor' in ch) {
        const perms = ch.permissionsFor(me);
        if (
          !perms ||
          !perms.has(PermissionsBitField.Flags.ViewChannel) ||
          !perms.has(PermissionsBitField.Flags.ReadMessageHistory)
        ) {
          warnings.push(`Skipped channel #${ch.name} (${ch.id}): missing ViewChannel/ReadMessageHistory`);
          continue;
        }
      }

      try {
        const msgs = await fetchBoundedMessages(ch, {
          limit: ctx.messageOptions.limitPerChannel,
          afterTimestamp: ctx.messageOptions.afterTimestamp,
          beforeTimestamp: ctx.messageOptions.beforeTimestamp,
        });

        const chunks = chunkArray(msgs, MESSAGE_CHUNK_SIZE);
        const chunkFiles: string[] = [];

        for (let i = 0; i < chunks.length; i += 1) {
          const relPath = `messages/${ch.id}_part${String(i + 1).padStart(3, '0')}.json`;
          await JsonStorage.writeJson(ctx.stagingDir, relPath, chunks[i]);
          chunkFiles.push(relPath);
          filesWritten.push(relPath);
        }

        totalMessages += msgs.length;
        channelManifests.push({
          channelId: ch.id,
          channelName: ch.name,
          messageCount: msgs.length,
          chunkFiles,
        });
      } catch (err) {
        warnings.push(
          `Failed to read messages in #${ch.name} (${ch.id}): ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    const indexData: MessagesIndexData = {
      totalMessages,
      channels: channelManifests,
      options: ctx.messageOptions,
      warnings,
    };

    await JsonStorage.writeJson(ctx.stagingDir, 'messages/index.json', indexData);
    filesWritten.push('messages/index.json');

    return {
      success: true,
      itemCount: totalMessages,
      filesWritten,
      warnings,
    };
  }
}
