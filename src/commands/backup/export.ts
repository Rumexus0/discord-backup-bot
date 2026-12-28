import { AttachmentBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { EMBED_COLORS, type SupportedLanguage } from '../../config/constants.js';
import { formatBytes } from '../../utils/helpers.js';
import { buildV2Card, EMOJI, formatUtcNow, v2Reply } from '../../utils/ui.js';
import type { CommandContext } from '../types.js';

const DISCORD_ATTACHMENT_LIMIT_BYTES = 24 * 1024 * 1024;

export async function handleExport(
  interaction: ChatInputCommandInteraction,
  ctx: CommandContext,
  lang: SupportedLanguage,
): Promise<void> {
  const guild = interaction.guild!;
  const backupId = interaction.options.getString('backup_id', true);

  const exported = await ctx.backupManager.exportBackupToZip(
    guild.id,
    backupId,
    interaction.user.id,
  );

  const sections = [
    {
      body: ctx.i18n.t(lang, 'commands.export.successDesc', {
        backupId,
        fileName: exported.fileName,
        size: formatBytes(exported.sizeBytes),
      }),
    },
  ];

  if (exported.sizeBytes <= DISCORD_ATTACHMENT_LIMIT_BYTES) {
    const file = new AttachmentBuilder(exported.zipPath, { name: exported.fileName });
    const card = buildV2Card({
      accentColor: EMBED_COLORS.SUCCESS,
      title: `${EMOJI.zip} ${ctx.i18n.t(lang, 'commands.export.successTitle')}`,
      sections,
      footer: `${guild.name} • ${formatUtcNow()}`,
    });
    await interaction.editReply(v2Reply(card, { files: [file] }));
  } else {
    sections.push({
      body: `${EMOJI.warn} **${ctx.i18n.t(lang, 'common.warnings')}**\n${ctx.i18n.t(lang, 'commands.export.tooLarge', { path: exported.zipPath })}`,
    });
    const card = buildV2Card({
      accentColor: EMBED_COLORS.WARNING,
      title: `${EMOJI.zip} ${ctx.i18n.t(lang, 'commands.export.successTitle')}`,
      sections,
      footer: `${guild.name} • ${formatUtcNow()}`,
    });
    await interaction.editReply(v2Reply(card));
  }
}
