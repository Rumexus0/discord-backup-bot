import {
  AttachmentBuilder,
  EmbedBuilder,
  type ChatInputCommandInteraction,
} from 'discord.js';
import { EMBED_COLORS, type SupportedLanguage } from '../../config/constants.js';
import { formatBytes } from '../../utils/helpers.js';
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

  const embed = new EmbedBuilder()
    .setColor(EMBED_COLORS.SUCCESS)
    .setTitle(ctx.i18n.t(lang, 'commands.export.successTitle'))
    .setDescription(
      ctx.i18n.t(lang, 'commands.export.successDesc', {
        backupId,
        fileName: exported.fileName,
        size: formatBytes(exported.sizeBytes),
      }),
    )
    .setTimestamp();

  if (exported.sizeBytes <= DISCORD_ATTACHMENT_LIMIT_BYTES) {
    const file = new AttachmentBuilder(exported.zipPath, { name: exported.fileName });
    await interaction.editReply({ embeds: [embed], files: [file] });
  } else {
    embed.addFields({
      name: ctx.i18n.t(lang, 'common.warnings'),
      value: ctx.i18n.t(lang, 'commands.export.tooLarge', { path: exported.zipPath }),
    });
    await interaction.editReply({ embeds: [embed] });
  }
}
