import { EmbedBuilder, type ChatInputCommandInteraction } from 'discord.js';
import {
  EMBED_COLORS,
  type ScheduleFrequency,
  type SupportedLanguage,
} from '../../config/constants.js';
import type { CommandContext } from '../types.js';

export async function handleSettings(
  interaction: ChatInputCommandInteraction,
  ctx: CommandContext,
  lang: SupportedLanguage,
): Promise<void> {
  const guild = interaction.guild!;
  const newLang = interaction.options.getString('language') as SupportedLanguage | null;
  const messageLimit = interaction.options.getInteger('message_limit');
  const autoEnabled = interaction.options.getBoolean('auto_enabled');
  const frequency = interaction.options.getString('frequency') as ScheduleFrequency | null;
  const intervalMinutes = interaction.options.getInteger('interval_minutes');
  const maxAutoBackups = interaction.options.getInteger('max_auto_backups');
  const notificationChannel = interaction.options.getChannel('notification_channel');

  if (frequency === 'custom' && intervalMinutes !== null && intervalMinutes < 15) {
    await interaction.editReply(ctx.i18n.t(lang, 'commands.settings.invalidInterval'));
    return;
  }

  const hasSettingsChange =
    newLang !== null ||
    messageLimit !== null ||
    maxAutoBackups !== null ||
    notificationChannel !== null;

  let settings = ctx.settingsRepo.getOrDefault(guild.id);
  if (hasSettingsChange) {
    settings = ctx.settingsRepo.upsert(guild.id, {
      ...(newLang ? { language: newLang } : {}),
      ...(messageLimit !== null ? { messageLimitPerChannel: messageLimit } : {}),
      ...(maxAutoBackups !== null ? { maxAutoBackups } : {}),
      ...(notificationChannel ? { notificationChannelId: notificationChannel.id } : {}),
    });
  }

  const activeLang = settings.language;

  let schedule = ctx.scheduleRepo.findByGuild(guild.id);
  if (autoEnabled !== null || frequency !== null || intervalMinutes !== null || maxAutoBackups !== null) {
    schedule = ctx.scheduleRepo.upsert({
      guildId: guild.id,
      enabled: autoEnabled ?? schedule?.enabled ?? false,
      frequency: frequency ?? schedule?.frequency ?? 'daily',
      intervalMinutes: intervalMinutes ?? schedule?.intervalMinutes,
      maxBackups: maxAutoBackups ?? schedule?.maxBackups ?? settings.maxAutoBackups,
      createdBy: interaction.user.id,
    });
  }

  const embed = new EmbedBuilder()
    .setColor(hasSettingsChange || autoEnabled !== null ? EMBED_COLORS.SUCCESS : EMBED_COLORS.PRIMARY)
    .setTitle(
      ctx.i18n.t(
        activeLang,
        hasSettingsChange || autoEnabled !== null
          ? 'commands.settings.updatedTitle'
          : 'commands.settings.title',
      ),
    )
    .addFields(
      {
        name: ctx.i18n.t(activeLang, 'commands.settings.languageLabel'),
        value: activeLang.toUpperCase(),
        inline: true,
      },
      {
        name: ctx.i18n.t(activeLang, 'commands.settings.messageLimitLabel'),
        value: String(settings.messageLimitPerChannel),
        inline: true,
      },
      {
        name: ctx.i18n.t(activeLang, 'commands.settings.autoBackupLabel'),
        value: ctx.i18n.t(activeLang, schedule?.enabled ? 'common.enabled' : 'common.disabled'),
        inline: true,
      },
      {
        name: ctx.i18n.t(activeLang, 'commands.settings.frequencyLabel'),
        value: schedule ? `${schedule.frequency} (${schedule.intervalMinutes}m)` : ctx.i18n.t(activeLang, 'common.none'),
        inline: true,
      },
      {
        name: ctx.i18n.t(activeLang, 'commands.settings.maxBackupsLabel'),
        value: String(schedule?.maxBackups ?? settings.maxAutoBackups),
        inline: true,
      },
      {
        name: ctx.i18n.t(activeLang, 'commands.settings.notifyChannelLabel'),
        value: settings.notificationChannelId
          ? `<#${settings.notificationChannelId}>`
          : ctx.i18n.t(activeLang, 'common.none'),
        inline: true,
      },
    )
    .setTimestamp();

  if (schedule?.enabled && schedule.nextRunAt) {
    embed.addFields({
      name: ctx.i18n.t(activeLang, 'commands.settings.nextRunLabel'),
      value: `${schedule.nextRunAt.slice(0, 19).replace('T', ' ')} UTC`,
    });
  }

  await interaction.editReply({ embeds: [embed] });
}
