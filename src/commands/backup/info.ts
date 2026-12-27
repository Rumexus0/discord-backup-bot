import { EmbedBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { EMBED_COLORS, type SupportedLanguage } from '../../config/constants.js';
import { formatBytes, formatDuration } from '../../utils/helpers.js';
import type { CommandContext } from '../types.js';

export async function handleInfo(
  interaction: ChatInputCommandInteraction,
  ctx: CommandContext,
  lang: SupportedLanguage,
): Promise<void> {
  const guild = interaction.guild!;
  const backupId = interaction.options.getString('backup_id', true);
  const record = ctx.backupRepo.findByGuildAndId(guild.id, backupId);

  if (!record) {
    await interaction.editReply(ctx.i18n.t(lang, 'common.backupNotFound', { backupId }));
    return;
  }

  const validation = await ctx.validator.validateDirectory(record.directoryPath, record);
  const integrityText = validation.valid
    ? `✅ ${ctx.i18n.t(lang, 'commands.info.integrityValid')}`
    : `❌ ${ctx.i18n.t(lang, 'commands.info.integrityInvalid', { count: validation.errors.length })}`;

  const embed = new EmbedBuilder()
    .setColor(validation.valid ? EMBED_COLORS.INFO : EMBED_COLORS.WARNING)
    .setTitle(`${ctx.i18n.t(lang, 'commands.info.title')} — ${record.name}`)
    .addFields(
      { name: ctx.i18n.t(lang, 'common.backupId'), value: `\`${record.id}\``, inline: true },
      { name: ctx.i18n.t(lang, 'common.type'), value: ctx.i18n.t(lang, `types.${record.type}`), inline: true },
      { name: ctx.i18n.t(lang, 'common.status'), value: ctx.i18n.t(lang, `common.${record.status === 'in_progress' ? 'inProgress' : record.status}`), inline: true },
      { name: ctx.i18n.t(lang, 'common.size'), value: formatBytes(record.sizeBytes), inline: true },
      { name: ctx.i18n.t(lang, 'common.duration'), value: formatDuration(record.durationMs), inline: true },
      { name: ctx.i18n.t(lang, 'commands.info.automatic'), value: ctx.i18n.t(lang, record.isAutomatic ? 'common.yes' : 'common.no'), inline: true },
      { name: ctx.i18n.t(lang, 'common.createdBy'), value: `<@${record.createdBy}>`, inline: true },
      { name: ctx.i18n.t(lang, 'common.date'), value: `${record.createdAt.slice(0, 19).replace('T', ' ')} UTC`, inline: true },
      { name: ctx.i18n.t(lang, 'commands.info.integrity'), value: integrityText, inline: true },
      {
        name: ctx.i18n.t(lang, 'common.categories'),
        value: record.categories.map((c) => ctx.i18n.t(lang, `categories.${c}`)).join(', '),
      },
      {
        name: ctx.i18n.t(lang, 'commands.info.checksum'),
        value: `\`${record.manifestChecksum.slice(0, 32)}...\``,
      },
    )
    .setTimestamp();

  if (!validation.valid) {
    embed.addFields({
      name: ctx.i18n.t(lang, 'common.errors'),
      value: validation.errors.slice(0, 5).join('\n').slice(0, 1024),
    });
  }

  await interaction.editReply({ embeds: [embed] });
}
