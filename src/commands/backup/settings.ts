import type { ChatInputCommandInteraction } from 'discord.js';
import {
  EMBED_COLORS,
  type ScheduleFrequency,
  type SupportedLanguage,
} from '../../config/constants.js';
import { buildNoticeCard, buildV2Card, EMOJI, formatUtcNow, v2Reply } from '../../utils/ui.js';
import type { CommandContext } from '../types.js';

export async function handleSettings(
  interaction: ChatInputCommandInteraction,
  ctx: CommandContext,
  lang: SupportedLanguage,
): Promise<void> {
  const guild = interaction.guild!;
  const newLang = interaction.options.getString('language') as SupportedLanguage | null;
  const autoEnabled = interaction.options.getBoolean('auto_enabled');
  const frequency = interaction.options.getString('frequency') as ScheduleFrequency | null;
  const intervalMinutes = interaction.options.getInteger('interval_minutes');
  const maxAutoBackups = interaction.options.getInteger('max_auto_backups');
  const notificationChannel = interaction.options.getChannel('notification_channel');

  if (frequency === 'custom' && intervalMinutes !== null && intervalMinutes < 15) {
    await interaction.editReply(
      v2Reply(
        buildNoticeCard(
          'warning',
          ctx.i18n.t(lang, 'commands.settings.title'),
          ctx.i18n.t(lang, 'commands.settings.invalidInterval'),
        ),
      ),
    );
    return;
  }

  const hasSettingsChange =
    newLang !== null || maxAutoBackups !== null || notificationChannel !== null;

  let settings = ctx.settingsRepo.getOrDefault(guild.id);
  if (hasSettingsChange) {
    settings = ctx.settingsRepo.upsert(guild.id, {
      ...(newLang ? { language: newLang } : {}),
      ...(maxAutoBackups !== null ? { maxAutoBackups } : {}),
      ...(notificationChannel ? { notificationChannelId: notificationChannel.id } : {}),
    });
  }

  const activeLang = settings.language;

  let schedule = ctx.scheduleRepo.findByGuild(guild.id);
  if (
    autoEnabled !== null ||
    frequency !== null ||
    intervalMinutes !== null ||
    maxAutoBackups !== null
  ) {
    schedule = ctx.scheduleRepo.upsert({
      guildId: guild.id,
      enabled: autoEnabled ?? schedule?.enabled ?? false,
      frequency: frequency ?? schedule?.frequency ?? 'daily',
      intervalMinutes: intervalMinutes ?? schedule?.intervalMinutes,
      maxBackups: maxAutoBackups ?? schedule?.maxBackups ?? settings.maxAutoBackups,
      createdBy: interaction.user.id,
    });
  }

  const changed = hasSettingsChange || autoEnabled !== null;
  const lines = [
    `${EMOJI.info} **${ctx.i18n.t(activeLang, 'commands.settings.languageLabel')}:** \`${activeLang.toUpperCase()}\``,
    `${schedule?.enabled ? EMOJI.ok : EMOJI.warn} **${ctx.i18n.t(activeLang, 'commands.settings.autoBackupLabel')}:** ${ctx.i18n.t(activeLang, schedule?.enabled ? 'common.enabled' : 'common.disabled')}`,
    `${EMOJI.load} **${ctx.i18n.t(activeLang, 'commands.settings.frequencyLabel')}:** ${schedule ? `\`${schedule.frequency} (${schedule.intervalMinutes} dk)\`` : ctx.i18n.t(activeLang, 'common.none')}`,
    `${EMOJI.zip} **${ctx.i18n.t(activeLang, 'commands.settings.maxBackupsLabel')}:** \`${schedule?.maxBackups ?? settings.maxAutoBackups}\``,
    `${EMOJI.shield} **${ctx.i18n.t(activeLang, 'commands.settings.notifyChannelLabel')}:** ${settings.notificationChannelId ? `<#${settings.notificationChannelId}>` : ctx.i18n.t(activeLang, 'common.none')}`,
  ];

  if (schedule?.enabled && schedule.nextRunAt) {
    lines.push(
      `${EMOJI.gear} **${ctx.i18n.t(activeLang, 'commands.settings.nextRunLabel')}:** \`${schedule.nextRunAt.slice(0, 19).replace('T', ' ')} UTC\``,
    );
  }

  const card = buildV2Card({
    accentColor: changed ? EMBED_COLORS.SUCCESS : EMBED_COLORS.PRIMARY,
    title: `${changed ? EMOJI.ok : EMOJI.gear} ${ctx.i18n.t(
      activeLang,
      changed ? 'commands.settings.updatedTitle' : 'commands.settings.title',
    )}`,
    subtitle: guild.name,
    sections: [{ body: lines.join('\n') }],
    footer: formatUtcNow(),
  });

  await interaction.editReply(v2Reply(card));
}
