import { EmbedBuilder, type ChatInputCommandInteraction } from 'discord.js';
import {
  EMBED_COLORS,
  type BackupCategory,
  type RestoreMode,
  type SupportedLanguage,
} from '../../config/constants.js';
import { ProgressService } from '../../services/ProgressService.js';
import { ValidationService } from '../../services/ValidationService.js';
import { formatDuration } from '../../utils/helpers.js';
import { askConfirmation, type CommandContext } from '../types.js';

export async function handleRestore(
  interaction: ChatInputCommandInteraction,
  ctx: CommandContext,
  lang: SupportedLanguage,
): Promise<void> {
  const guild = interaction.guild!;
  const backupId = interaction.options.getString('backup_id', true);
  const mode = interaction.options.getString('mode', true) as RestoreMode;
  const rawCategories = interaction.options.getString('categories');
  const includeMessages = interaction.options.getBoolean('include_messages') ?? false;

  const record = ctx.backupRepo.findByGuildAndId(guild.id, backupId);
  if (!record) {
    await interaction.editReply(ctx.i18n.t(lang, 'common.backupNotFound', { backupId }));
    return;
  }

  const validation = await ctx.validator.validateDirectory(record.directoryPath, record);
  if (!validation.valid) {
    await interaction.editReply(
      ctx.i18n.t(lang, 'commands.restore.validationFailed', {
        error: validation.errors.slice(0, 3).join('; '),
      }),
    );
    return;
  }

  let selectedCategories: BackupCategory[] = [...record.categories];
  if (mode === 'selective' && rawCategories) {
    const parsed = ValidationService.resolveCategories('custom', rawCategories);
    if (parsed.invalid.length > 0 || parsed.categories.length === 0) {
      await interaction.editReply(
        ctx.i18n.t(lang, 'commands.create.invalidCategories', {
          invalid: parsed.invalid.join(', ') || 'empty',
          valid: record.categories.join(', '),
        }),
      );
      return;
    }
    selectedCategories = parsed.categories.filter((c) => record.categories.includes(c));
  }

  const confirmEmbed = new EmbedBuilder()
    .setColor(mode === 'full' ? EMBED_COLORS.ERROR : EMBED_COLORS.WARNING)
    .setTitle(ctx.i18n.t(lang, 'commands.restore.confirmTitle'))
    .setDescription(
      ctx.i18n.t(lang, 'commands.restore.confirmDesc', {
        backupId,
        mode: ctx.i18n.t(lang, `restoreModes.${mode}`),
        categories: selectedCategories.map((c) => ctx.i18n.t(lang, `categories.${c}`)).join(', '),
      }) +
        (mode === 'full'
          ? `\n\n⚠️ ${ctx.i18n.t(lang, 'commands.restore.confirmFullWarning')}`
          : ''),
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

  const progress = new ProgressService(selectedCategories, async () => {
    const embed = new EmbedBuilder()
      .setColor(EMBED_COLORS.INFO)
      .setTitle(ctx.i18n.t(lang, 'commands.restore.progressTitle'))
      .setDescription(
        `${ctx.i18n.t(lang, 'commands.restore.progressDesc', { backupId })}\n\n${progress.formatForEmbed(ctx.i18n, lang)}`,
      )
      .setTimestamp();
    await interaction.editReply({ embeds: [embed] }).catch(() => undefined);
  });

  const settings = ctx.settingsRepo.getOrDefault(guild.id);
  const report = await ctx.restoreManager.restoreBackup(
    guild,
    {
      backupId,
      mode,
      categories: selectedCategories,
      requestedBy: interaction.user.id,
      language: lang,
      allowDestructiveDelete: mode === 'full',
      restoreMessages: includeMessages,
      maxMessagesPerChannel: settings.messageLimitPerChannel,
    },
    progress,
  );

  const succeeded = report.reports.reduce((a, r) => a + r.succeeded, 0);
  const skipped = report.reports.reduce((a, r) => a + r.skipped, 0);
  const failed = report.reports.reduce((a, r) => a + r.failed, 0);

  const resultEmbed = new EmbedBuilder()
    .setColor(
      report.status === 'completed'
        ? EMBED_COLORS.SUCCESS
        : report.status === 'partial'
          ? EMBED_COLORS.WARNING
          : EMBED_COLORS.ERROR,
    )
    .setTitle(
      ctx.i18n.t(
        lang,
        report.status === 'completed'
          ? 'commands.restore.successTitle'
          : report.status === 'partial'
            ? 'commands.restore.partialTitle'
            : 'commands.restore.failedTitle',
      ),
    )
    .setDescription(
      ctx.i18n.t(lang, 'commands.restore.statsLine', { succeeded, skipped, failed }),
    )
    .addFields(
      { name: ctx.i18n.t(lang, 'common.backupId'), value: `\`${backupId}\``, inline: true },
      { name: ctx.i18n.t(lang, 'common.duration'), value: formatDuration(report.durationMs), inline: true },
    )
    .setTimestamp();

  const warnings = report.reports.flatMap((r) => r.warnings);
  if (warnings.length > 0) {
    resultEmbed.addFields({
      name: `${ctx.i18n.t(lang, 'common.warnings')} (${warnings.length})`,
      value: warnings.slice(0, 5).map((w) => `• ${w}`).join('\n').slice(0, 1024),
    });
  }

  const errors = report.reports.flatMap((r) => r.errors);
  if (errors.length > 0) {
    resultEmbed.addFields({
      name: `${ctx.i18n.t(lang, 'common.errors')} (${errors.length})`,
      value: errors.slice(0, 5).map((e) => `• ${e}`).join('\n').slice(0, 1024),
    });
  }

  await interaction.editReply({ embeds: [resultEmbed] });
}
