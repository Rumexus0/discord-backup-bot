import { EmbedBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { EMBED_COLORS, type SupportedLanguage } from '../../config/constants.js';
import { askConfirmation, type CommandContext } from '../types.js';

export async function handleDelete(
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

  const confirmEmbed = new EmbedBuilder()
    .setColor(EMBED_COLORS.WARNING)
    .setTitle(ctx.i18n.t(lang, 'commands.delete.confirmTitle'))
    .setDescription(
      ctx.i18n.t(lang, 'commands.delete.confirmDesc', {
        backupId: record.id,
        name: record.name,
      }),
    )
    .setTimestamp();

  const confirmed = await askConfirmation(interaction, confirmEmbed, ctx.i18n, lang);
  if (!confirmed) {
    await interaction.editReply({
      content: ctx.i18n.t(lang, 'common.operationCancelled'),
      embeds: [],
      components: [],
    });
    return;
  }

  await ctx.backupManager.deleteBackup(guild.id, record.id, interaction.user.id);

  const doneEmbed = new EmbedBuilder()
    .setColor(EMBED_COLORS.SUCCESS)
    .setTitle(ctx.i18n.t(lang, 'commands.delete.successTitle'))
    .setDescription(ctx.i18n.t(lang, 'commands.delete.successDesc', { backupId: record.id }))
    .setTimestamp();

  await interaction.editReply({ embeds: [doneEmbed], components: [] });
}
