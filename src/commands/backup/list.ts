import { EmbedBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { EMBED_COLORS, type SupportedLanguage } from '../../config/constants.js';
import { formatBytes } from '../../utils/helpers.js';
import type { CommandContext } from '../types.js';

export async function handleList(
  interaction: ChatInputCommandInteraction,
  ctx: CommandContext,
  lang: SupportedLanguage,
): Promise<void> {
  const guild = interaction.guild!;
  const backups = ctx.backupRepo.listByGuild(guild.id, 20);

  if (backups.length === 0) {
    const empty = new EmbedBuilder()
      .setColor(EMBED_COLORS.NEUTRAL)
      .setTitle(ctx.i18n.t(lang, 'commands.list.title'))
      .setDescription(ctx.i18n.t(lang, 'commands.list.empty'))
      .setTimestamp();
    await interaction.editReply({ embeds: [empty] });
    return;
  }

  const lines = backups.map((b) => {
    const date = b.createdAt.slice(0, 16).replace('T', ' ');
    return `• \`${b.id}\` — **${b.name}**\n  ${ctx.i18n.t(lang, `types.${b.type}`)} | ${formatBytes(b.sizeBytes)} | ${date} UTC`;
  });

  const embed = new EmbedBuilder()
    .setColor(EMBED_COLORS.PRIMARY)
    .setTitle(ctx.i18n.t(lang, 'commands.list.title'))
    .setDescription(lines.join('\n\n').slice(0, 4096))
    .setFooter({ text: ctx.i18n.t(lang, 'commands.list.total', { count: backups.length }) })
    .setTimestamp();

  await interaction.editReply({ embeds: [embed] });
}
