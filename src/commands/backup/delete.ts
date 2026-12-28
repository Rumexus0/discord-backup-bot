import type { ChatInputCommandInteraction } from 'discord.js';
import { EMBED_COLORS, type SupportedLanguage } from '../../config/constants.js';
import { buildNoticeCard, buildV2Card, EMOJI, formatUtcNow, v2Reply } from '../../utils/ui.js';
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
    await interaction.editReply(
      v2Reply(
        buildNoticeCard(
          'error',
          ctx.i18n.t(lang, 'commands.delete.confirmTitle'),
          ctx.i18n.t(lang, 'common.backupNotFound', { backupId }),
        ),
      ),
    );
    return;
  }

  const confirmed = await askConfirmation(
    interaction,
    {
      accentColor: EMBED_COLORS.WARNING,
      title: `${EMOJI.trash} ${ctx.i18n.t(lang, 'commands.delete.confirmTitle')}`,
      subtitle: ctx.i18n.t(lang, 'commands.delete.confirmDesc', {
        backupId: record.id,
        name: record.name,
      }),
    },
    ctx.i18n,
    lang,
  );

  if (!confirmed) {
    await interaction.editReply(
      v2Reply(
        buildNoticeCard(
          'info',
          ctx.i18n.t(lang, 'commands.delete.confirmTitle'),
          ctx.i18n.t(lang, 'common.operationCancelled'),
        ),
      ),
    );
    return;
  }

  await ctx.backupManager.deleteBackup(guild.id, record.id, interaction.user.id);

  const doneCard = buildV2Card({
    accentColor: EMBED_COLORS.SUCCESS,
    title: `${EMOJI.ok} ${ctx.i18n.t(lang, 'commands.delete.successTitle')}`,
    subtitle: ctx.i18n.t(lang, 'commands.delete.successDesc', { backupId: record.id }),
    footer: `${guild.name} • ${formatUtcNow()}`,
  });

  await interaction.editReply(v2Reply(doneCard));
}
