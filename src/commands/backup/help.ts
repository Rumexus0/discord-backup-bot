import { EmbedBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { EMBED_COLORS, type SupportedLanguage } from '../../config/constants.js';
import type { CommandContext } from '../types.js';

export async function handleHelp(
  interaction: ChatInputCommandInteraction,
  ctx: CommandContext,
  lang: SupportedLanguage,
): Promise<void> {
  const commandLines = [
    `• \`/backup create\` — ${ctx.i18n.t(lang, 'commands.create.description')}`,
    `• \`/backup list\` — ${ctx.i18n.t(lang, 'commands.list.description')}`,
    `• \`/backup info\` — ${ctx.i18n.t(lang, 'commands.info.description')}`,
    `• \`/backup restore\` — ${ctx.i18n.t(lang, 'commands.restore.description')}`,
    `• \`/backup delete\` — ${ctx.i18n.t(lang, 'commands.delete.description')}`,
    `• \`/backup export\` — ${ctx.i18n.t(lang, 'commands.export.description')}`,
    `• \`/backup import\` — ${ctx.i18n.t(lang, 'commands.import.description')}`,
    `• \`/backup compare\` — ${ctx.i18n.t(lang, 'commands.compare.description')}`,
    `• \`/backup settings\` — ${ctx.i18n.t(lang, 'commands.settings.description')}`,
    `• \`/backup help\` — ${ctx.i18n.t(lang, 'commands.help.description')}`,
  ];

  const limitations = [
    ctx.i18n.t(lang, 'apiLimitations.messageIds'),
    ctx.i18n.t(lang, 'apiLimitations.messageAuthor'),
    ctx.i18n.t(lang, 'apiLimitations.messageTimestamp'),
    ctx.i18n.t(lang, 'apiLimitations.managedRoles'),
    ctx.i18n.t(lang, 'apiLimitations.higherRoles'),
    ctx.i18n.t(lang, 'apiLimitations.serverVanity'),
  ];

  const embed = new EmbedBuilder()
    .setColor(EMBED_COLORS.PRIMARY)
    .setTitle(ctx.i18n.t(lang, 'commands.help.title'))
    .setDescription(ctx.i18n.t(lang, 'commands.help.intro'))
    .addFields(
      {
        name: ctx.i18n.t(lang, 'commands.help.commandsField'),
        value: commandLines.join('\n'),
      },
      {
        name: ctx.i18n.t(lang, 'commands.help.securityField'),
        value: ctx.i18n.t(lang, 'commands.help.securityValue'),
      },
      {
        name: ctx.i18n.t(lang, 'commands.help.limitationsField'),
        value: limitations.map((l) => `• ${l}`).join('\n'),
      },
    )
    .setTimestamp();

  await interaction.editReply({ embeds: [embed] });
}
