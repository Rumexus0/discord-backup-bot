import type { ChatInputCommandInteraction } from 'discord.js';
import {
  EMBED_COLORS,
  type BackupCategory,
  type RestoreMode,
  type SupportedLanguage,
} from '../../config/constants.js';
import { ProgressService } from '../../services/ProgressService.js';
import { ValidationService } from '../../services/ValidationService.js';
import { formatDuration } from '../../utils/helpers.js';
import {
  buildNoticeCard,
  buildV2Card,
  EMOJI,
  formatUtcNow,
  v2Reply,
  type V2CardSection,
} from '../../utils/ui.js';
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

  const record = ctx.backupRepo.findByGuildAndId(guild.id, backupId);
  if (!record) {
    await interaction.editReply(
      v2Reply(
        buildNoticeCard(
          'error',
          ctx.i18n.t(lang, 'commands.restore.progressTitle'),
          ctx.i18n.t(lang, 'common.backupNotFound', { backupId }),
        ),
      ),
    );
    return;
  }

  const validation = await ctx.validator.validateDirectory(record.directoryPath, record);
  if (!validation.valid) {
    await interaction.editReply(
      v2Reply(
        buildNoticeCard(
          'error',
          ctx.i18n.t(lang, 'commands.restore.failedTitle'),
          ctx.i18n.t(lang, 'commands.restore.validationFailed', {
            error: validation.errors.slice(0, 3).join('; '),
          }),
        ),
      ),
    );
    return;
  }

  let selectedCategories: BackupCategory[] = [...record.categories];
  if (mode === 'selective' && rawCategories) {
    const parsed = ValidationService.resolveCategories('custom', rawCategories);
    if (parsed.invalid.length > 0 || parsed.categories.length === 0) {
      await interaction.editReply(
        v2Reply(
          buildNoticeCard(
            'error',
            ctx.i18n.t(lang, 'commands.restore.failedTitle'),
            ctx.i18n.t(lang, 'commands.create.invalidCategories', {
              invalid: parsed.invalid.join(', ') || 'empty',
              valid: record.categories.join(', '),
            }),
          ),
        ),
      );
      return;
    }
    selectedCategories = parsed.categories.filter((c) => record.categories.includes(c));
  }

  const confirmed = await askConfirmation(
    interaction,
    {
      accentColor: mode === 'full' ? EMBED_COLORS.ERROR : EMBED_COLORS.WARNING,
      title: `${EMOJI.restore} ${ctx.i18n.t(lang, 'commands.restore.confirmTitle')}`,
      subtitle: ctx.i18n.t(lang, 'commands.restore.confirmDesc', {
        backupId,
        mode: ctx.i18n.t(lang, `restoreModes.${mode}`),
        categories: selectedCategories.map((c) => ctx.i18n.t(lang, `categories.${c}`)).join(', '),
      }),
      details:
        mode === 'full'
          ? `${EMOJI.warn} ${ctx.i18n.t(lang, 'commands.restore.confirmFullWarning')}`
          : undefined,
    },
    ctx.i18n,
    lang,
  );

  if (!confirmed) {
    await interaction.editReply(
      v2Reply(
        buildNoticeCard(
          'info',
          ctx.i18n.t(lang, 'commands.restore.confirmTitle'),
          ctx.i18n.t(lang, 'common.operationCancelled'),
        ),
      ),
    );
    return;
  }

  const renderProgress = () =>
    buildV2Card({
      accentColor: EMBED_COLORS.INFO,
      title: `${EMOJI.load} ${ctx.i18n.t(lang, 'commands.restore.progressTitle')}`,
      subtitle: ctx.i18n.t(lang, 'commands.restore.progressDesc', { backupId }),
      sections: [{ body: progress.formatForEmbed(ctx.i18n, lang) }],
      footer: `${guild.name} • ${formatUtcNow()}`,
    });

  const progress = new ProgressService(selectedCategories, async () => {
    await interaction.editReply(v2Reply(renderProgress())).catch(() => undefined);
  });

  await interaction.editReply(v2Reply(renderProgress()));

  const report = await ctx.restoreManager.restoreBackup(
    guild,
    {
      backupId,
      mode,
      categories: selectedCategories,
      requestedBy: interaction.user.id,
      language: lang,
      allowDestructiveDelete: mode === 'full',
      restoreMessages: false,
      maxMessagesPerChannel: 0,
    },
    progress,
  );

  const succeeded = report.reports.reduce((a, r) => a + r.succeeded, 0);
  const skipped = report.reports.reduce((a, r) => a + r.skipped, 0);
  const failed = report.reports.reduce((a, r) => a + r.failed, 0);

  const statusIcon =
    report.status === 'completed'
      ? EMOJI.ok
      : report.status === 'partial'
        ? EMOJI.warn
        : EMOJI.err;

  const sections: V2CardSection[] = [
    {
      body: [
        `${EMOJI.shield} **${ctx.i18n.t(lang, 'common.backupId')}:** \`${backupId}\``,
        `${EMOJI.restore} **${ctx.i18n.t(lang, 'common.duration')}:** \`${formatDuration(report.durationMs)}\``,
        `${statusIcon} ${ctx.i18n.t(lang, 'commands.restore.statsLine', { succeeded, skipped, failed })}`,
      ].join('\n'),
    },
  ];

  const warnings = report.reports.flatMap((r) => r.warnings);
  if (warnings.length > 0) {
    sections.push({
      heading: `${EMOJI.warn} ${ctx.i18n.t(lang, 'common.warnings')} (${warnings.length})`,
      body: warnings.slice(0, 5).map((w) => `• ${w}`).join('\n').slice(0, 1024),
    });
  }

  const errors = report.reports.flatMap((r) => r.errors);
  if (errors.length > 0) {
    sections.push({
      heading: `${EMOJI.err} ${ctx.i18n.t(lang, 'common.errors')} (${errors.length})`,
      body: errors.slice(0, 5).map((e) => `• ${e}`).join('\n').slice(0, 1024),
    });
  }

  const resultCard = buildV2Card({
    accentColor:
      report.status === 'completed'
        ? EMBED_COLORS.SUCCESS
        : report.status === 'partial'
          ? EMBED_COLORS.WARNING
          : EMBED_COLORS.ERROR,
    title: `${statusIcon} ${ctx.i18n.t(
      lang,
      report.status === 'completed'
        ? 'commands.restore.successTitle'
        : report.status === 'partial'
          ? 'commands.restore.partialTitle'
          : 'commands.restore.failedTitle',
    )}`,
    sections,
    footer: `${guild.name} • ${formatUtcNow()}`,
  });

  await interaction.editReply(v2Reply(resultCard));
}
