import type { ChatInputCommandInteraction } from 'discord.js';
import {
  BACKUP_CATEGORIES,
  EMBED_COLORS,
  type BackupType,
  type SupportedLanguage,
} from '../../config/constants.js';
import { ProgressService } from '../../services/ProgressService.js';
import { ValidationService } from '../../services/ValidationService.js';
import { formatBytes, formatDuration } from '../../utils/helpers.js';
import { buildNoticeCard, buildV2Card, EMOJI, formatUtcNow, v2Reply } from '../../utils/ui.js';
import type { CommandContext } from '../types.js';

export async function handleCreate(
  interaction: ChatInputCommandInteraction,
  ctx: CommandContext,
  lang: SupportedLanguage,
): Promise<void> {
  const guild = interaction.guild!;
  const settings = ctx.settingsRepo.getOrDefault(guild.id);

  if (ctx.backupManager.isGuildLocked(guild.id)) {
    await interaction.editReply(
      v2Reply(
        buildNoticeCard(
          'warning',
          ctx.i18n.t(lang, 'commands.create.progressTitle'),
          ctx.i18n.t(lang, 'commands.create.alreadyRunning'),
        ),
      ),
    );
    return;
  }

  const name = interaction.options.getString('name') ?? undefined;
  const type = (interaction.options.getString('type') as BackupType | null) ?? settings.defaultBackupType;
  const rawCategories = interaction.options.getString('categories');

  const { categories, invalid } = ValidationService.resolveCategories(type, rawCategories);
  if (invalid.length > 0 || categories.length === 0) {
    await interaction.editReply(
      v2Reply(
        buildNoticeCard(
          'error',
          ctx.i18n.t(lang, 'commands.create.progressTitle'),
          ctx.i18n.t(lang, 'commands.create.invalidCategories', {
            invalid: invalid.join(', ') || 'empty',
            valid: BACKUP_CATEGORIES.join(', '),
          }),
        ),
      ),
    );
    return;
  }

  const renderProgress = () =>
    buildV2Card({
      accentColor: EMBED_COLORS.INFO,
      title: `${EMOJI.load} ${ctx.i18n.t(lang, 'commands.create.progressTitle')}`,
      subtitle: ctx.i18n.t(lang, 'commands.create.progressDesc', { guildName: guild.name }),
      sections: [{ body: progress.formatForEmbed(ctx.i18n, lang) }],
      footer: `${guild.name} • ${formatUtcNow()}`,
    });

  const progress = new ProgressService(categories, async () => {
    await interaction.editReply(v2Reply(renderProgress())).catch(() => undefined);
  });

  await interaction.editReply(v2Reply(renderProgress()));

  const result = await ctx.backupManager.createBackup(
    guild,
    {
      name,
      type,
      categories,
      createdBy: interaction.user.id,
      language: lang,
    },
    progress,
  );

  const meta = result.metadata;
  const isPartial = meta.status === 'partial';
  const summaryLines = [
    `${EMOJI.shield} **${ctx.i18n.t(lang, 'common.backupId')}:** \`${meta.backupId}\``,
    `${EMOJI.info} **${ctx.i18n.t(lang, 'common.server')}:** ${guild.name}`,
    `${isPartial ? EMOJI.warn : EMOJI.ok} **${ctx.i18n.t(lang, 'common.status')}:** ${ctx.i18n.t(lang, `common.${isPartial ? 'partial' : 'completed'}`)}`,
    `${EMOJI.save} **${ctx.i18n.t(lang, 'common.type')}:** ${ctx.i18n.t(lang, `types.${meta.type}`)}`,
    `${EMOJI.zip} **${ctx.i18n.t(lang, 'common.size')}:** \`${formatBytes(result.manifest.totalSizeBytes)}\` · **${ctx.i18n.t(lang, 'common.duration')}:** \`${formatDuration(meta.durationMs)}\``,
  ];

  const sections = [
    { body: summaryLines.join('\n') },
    {
      heading: ctx.i18n.t(lang, 'common.categories'),
      body: meta.categories.map((c) => `\`${ctx.i18n.t(lang, `categories.${c}`)}\``).join('  '),
    },
  ];

  if (meta.warnings.length > 0) {
    sections.push({
      heading: `${EMOJI.warn} ${ctx.i18n.t(lang, 'common.warnings')} (${meta.warnings.length})`,
      body: meta.warnings
        .slice(0, 5)
        .map((w) => `• **[${w.category}]** ${w.message}`)
        .join('\n')
        .slice(0, 1024),
    });
  }

  ctx.logger.audit({
    guildId: guild.id,
    userId: interaction.user.id,
    action: 'backup.create',
    targetId: meta.backupId,
    status: 'success',
    details: { type: meta.type, status: meta.status },
  });

  const doneCard = buildV2Card({
    accentColor: isPartial ? EMBED_COLORS.WARNING : EMBED_COLORS.SUCCESS,
    title: `${isPartial ? EMOJI.warn : EMOJI.ok} ${ctx.i18n.t(
      lang,
      isPartial ? 'commands.create.partialTitle' : 'commands.create.successTitle',
    )}`,
    sections,
    footer: `${meta.createdAt.slice(0, 19).replace('T', ' ')} UTC`,
  });

  await interaction.editReply(v2Reply(doneCard));
}
