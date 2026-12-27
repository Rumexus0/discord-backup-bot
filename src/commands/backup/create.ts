import { EmbedBuilder, type ChatInputCommandInteraction } from 'discord.js';
import {
  BACKUP_CATEGORIES,
  EMBED_COLORS,
  type BackupType,
  type SupportedLanguage,
} from '../../config/constants.js';
import { ProgressService } from '../../services/ProgressService.js';
import { ValidationService } from '../../services/ValidationService.js';
import { formatBytes, formatDuration } from '../../utils/helpers.js';
import type { CommandContext } from '../types.js';

export async function handleCreate(
  interaction: ChatInputCommandInteraction,
  ctx: CommandContext,
  lang: SupportedLanguage,
): Promise<void> {
  const guild = interaction.guild!;
  const settings = ctx.settingsRepo.getOrDefault(guild.id);

  if (ctx.backupManager.isGuildLocked(guild.id)) {
    await interaction.editReply(ctx.i18n.t(lang, 'commands.create.alreadyRunning'));
    return;
  }

  const name = interaction.options.getString('name') ?? undefined;
  const type = (interaction.options.getString('type') as BackupType | null) ?? settings.defaultBackupType;
  const rawCategories = interaction.options.getString('categories');
  const messageLimit =
    interaction.options.getInteger('message_limit') ?? settings.messageLimitPerChannel;

  const { categories, invalid } = ValidationService.resolveCategories(type, rawCategories);
  if (invalid.length > 0 || categories.length === 0) {
    await interaction.editReply(
      ctx.i18n.t(lang, 'commands.create.invalidCategories', {
        invalid: invalid.join(', ') || 'empty',
        valid: BACKUP_CATEGORIES.join(', '),
      }),
    );
    return;
  }

  const progress = new ProgressService(categories, async () => {
    const embed = new EmbedBuilder()
      .setColor(EMBED_COLORS.INFO)
      .setTitle(ctx.i18n.t(lang, 'commands.create.progressTitle'))
      .setDescription(
        `${ctx.i18n.t(lang, 'commands.create.progressDesc', { guildName: guild.name })}\n\n${progress.formatForEmbed(ctx.i18n, lang)}`,
      )
      .setTimestamp();
    await interaction.editReply({ embeds: [embed] }).catch(() => undefined);
  });

  const initialEmbed = new EmbedBuilder()
    .setColor(EMBED_COLORS.INFO)
    .setTitle(ctx.i18n.t(lang, 'commands.create.progressTitle'))
    .setDescription(
      `${ctx.i18n.t(lang, 'commands.create.progressDesc', { guildName: guild.name })}\n\n${progress.formatForEmbed(ctx.i18n, lang)}`,
    )
    .setTimestamp();
  await interaction.editReply({ embeds: [initialEmbed] });

  const result = await ctx.backupManager.createBackup(
    guild,
    {
      name,
      type,
      categories,
      createdBy: interaction.user.id,
      language: lang,
      messageOptions: { limitPerChannel: messageLimit },
    },
    progress,
  );

  const meta = result.metadata;
  const isPartial = meta.status === 'partial';
  const embed = new EmbedBuilder()
    .setColor(isPartial ? EMBED_COLORS.WARNING : EMBED_COLORS.SUCCESS)
    .setTitle(
      ctx.i18n.t(
        lang,
        isPartial ? 'commands.create.partialTitle' : 'commands.create.successTitle',
      ),
    )
    .addFields(
      { name: ctx.i18n.t(lang, 'common.backupId'), value: `\`${meta.backupId}\``, inline: true },
      { name: ctx.i18n.t(lang, 'common.server'), value: guild.name, inline: true },
      { name: ctx.i18n.t(lang, 'common.status'), value: ctx.i18n.t(lang, `common.${meta.status === 'partial' ? 'partial' : 'completed'}`), inline: true },
      { name: ctx.i18n.t(lang, 'common.type'), value: ctx.i18n.t(lang, `types.${meta.type}`), inline: true },
      { name: ctx.i18n.t(lang, 'common.size'), value: formatBytes(result.manifest.totalSizeBytes), inline: true },
      { name: ctx.i18n.t(lang, 'common.duration'), value: formatDuration(meta.durationMs), inline: true },
      {
        name: ctx.i18n.t(lang, 'common.categories'),
        value: meta.categories.map((c) => ctx.i18n.t(lang, `categories.${c}`)).join(', '),
      },
    )
    .setTimestamp(new Date(meta.createdAt));

  if (meta.warnings.length > 0) {
    embed.addFields({
      name: `${ctx.i18n.t(lang, 'common.warnings')} (${meta.warnings.length})`,
      value: meta.warnings
        .slice(0, 5)
        .map((w) => `• [${w.category}] ${w.message}`)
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

  await interaction.editReply({ embeds: [embed] });
}
