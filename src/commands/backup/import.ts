import fsp from 'node:fs/promises';
import path from 'node:path';
import type { ChatInputCommandInteraction } from 'discord.js';
import { EMBED_COLORS, type SupportedLanguage } from '../../config/constants.js';
import { ValidationService } from '../../services/ValidationService.js';
import { FileManager } from '../../storage/FileManager.js';
import { formatBytes, generateBackupId } from '../../utils/helpers.js';
import { buildNoticeCard, buildV2Card, EMOJI, formatUtcNow, v2Reply } from '../../utils/ui.js';
import type { CommandContext } from '../types.js';

export async function handleImport(
  interaction: ChatInputCommandInteraction,
  ctx: CommandContext,
  lang: SupportedLanguage,
): Promise<void> {
  const guild = interaction.guild!;
  const attachment = interaction.options.getAttachment('file', true);
  const customName = interaction.options.getString('name') ?? undefined;

  if (!attachment.name.toLowerCase().endsWith('.zip')) {
    await interaction.editReply(
      v2Reply(
        buildNoticeCard(
          'error',
          ctx.i18n.t(lang, 'commands.import.successTitle'),
          ctx.i18n.t(lang, 'commands.import.invalidFile'),
        ),
      ),
    );
    return;
  }

  if (attachment.size > ctx.config.maxZipSizeBytes) {
    await interaction.editReply(
      v2Reply(
        buildNoticeCard(
          'error',
          ctx.i18n.t(lang, 'commands.import.successTitle'),
          ctx.i18n.t(lang, 'commands.import.failed', {
            error: `ZIP exceeds limit (${formatBytes(attachment.size)})`,
          }),
        ),
      ),
    );
    return;
  }

  const tempZipPath = path.join(ctx.config.tempPath, `upload_${generateBackupId()}.zip`);
  await FileManager.ensureDir(path.dirname(tempZipPath));

  try {
    if (!ValidationService.isSafeHttpUrl(attachment.url)) {
      throw new Error('Unsafe attachment URL rejected');
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);
    let buffer: Buffer;
    try {
      const res = await fetch(attachment.url, { signal: controller.signal });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} downloading attachment`);
      }
      const contentLength = res.headers.get('content-length');
      if (contentLength && Number(contentLength) > ctx.config.maxZipSizeBytes) {
        throw new Error('ZIP attachment exceeds size limit');
      }
      buffer = Buffer.from(await res.arrayBuffer());
    } finally {
      clearTimeout(timeout);
    }
    if (buffer.byteLength > ctx.config.maxZipSizeBytes) {
      throw new Error('Downloaded ZIP exceeds size limit');
    }
    await fsp.writeFile(tempZipPath, buffer);

    const record = await ctx.backupManager.importBackupFromZip(
      guild.id,
      tempZipPath,
      interaction.user.id,
      {
        customName,
        language: lang,
        limits: {
          maxZipSizeBytes: ctx.config.maxZipSizeBytes,
          maxUncompressedSizeBytes: ctx.config.maxUncompressedSizeBytes,
          maxEntries: ctx.config.maxZipEntries,
        },
      },
    );

    const card = buildV2Card({
      accentColor: EMBED_COLORS.SUCCESS,
      title: `${EMOJI.ok} ${ctx.i18n.t(lang, 'commands.import.successTitle')}`,
      subtitle: ctx.i18n.t(lang, 'commands.import.successDesc', { backupId: record.id }),
      sections: [
        {
          body: [
            `${EMOJI.shield} **${ctx.i18n.t(lang, 'common.backupId')}:** \`${record.id}\``,
            `${EMOJI.zip} **${ctx.i18n.t(lang, 'common.size')}:** \`${formatBytes(record.sizeBytes)}\``,
          ].join('\n'),
        },
      ],
      footer: `${guild.name} • ${formatUtcNow()}`,
    });

    await interaction.editReply(v2Reply(card));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await interaction.editReply(
      v2Reply(
        buildNoticeCard(
          'error',
          ctx.i18n.t(lang, 'commands.import.successTitle'),
          ctx.i18n.t(lang, 'commands.import.failed', { error: msg }),
        ),
      ),
    );
  } finally {
    await FileManager.removeFile(tempZipPath).catch(() => undefined);
  }
}
