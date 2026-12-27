import { EmbedBuilder, type Client } from 'discord.js';
import { EMBED_COLORS, SCHEDULER_TICK_INTERVAL_MS } from '../config/constants.js';
import type { BackupRepository } from '../database/repositories/BackupRepository.js';
import type { GuildSettingsRepository } from '../database/repositories/GuildSettingsRepository.js';
import type { ScheduleRepository } from '../database/repositories/ScheduleRepository.js';
import type { I18nService } from '../services/I18nService.js';
import type { LoggingService } from '../services/LoggingService.js';
import type { ScheduleRecord } from '../types/database.js';
import type { BackupManager } from './BackupManager.js';

export class BackupScheduler {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly deps: {
      client: Client;
      backupManager: BackupManager;
      backupRepo: BackupRepository;
      scheduleRepo: ScheduleRepository;
      settingsRepo: GuildSettingsRepository;
      i18n: I18nService;
      logger: LoggingService;
      tickIntervalMs?: number;
    },
  ) {}

  public start(): void {
    if (this.timer) {
      return;
    }
    const interval = this.deps.tickIntervalMs ?? SCHEDULER_TICK_INTERVAL_MS;
    this.timer = setInterval(() => {
      void this.tick();
    }, interval);
    this.timer.unref?.();
    this.deps.logger.info('BackupScheduler started', { intervalMs: interval });
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
      this.deps.logger.info('BackupScheduler stopped');
    }
  }

  public async tick(now: Date = new Date()): Promise<number> {
    if (this.running) {
      return 0;
    }
    this.running = true;
    let processed = 0;

    try {
      const due = this.deps.scheduleRepo.listDue(now.toISOString());
      for (const schedule of due) {
        processed += 1;
        await this.executeSchedule(schedule, now);
      }
    } finally {
      this.running = false;
    }

    return processed;
  }

  private async executeSchedule(schedule: ScheduleRecord, now: Date): Promise<void> {
    const nextRunAt = new Date(
      now.getTime() + schedule.intervalMinutes * 60_000,
    ).toISOString();

    if (this.deps.backupManager.isGuildLocked(schedule.guildId)) {
      this.deps.scheduleRepo.recordRun(schedule.guildId, {
        status: 'skipped_busy',
        error: null,
        nextRunAt,
      });
      return;
    }

    const guild = this.deps.client.guilds.cache.get(schedule.guildId);
    if (!guild) {
      this.deps.scheduleRepo.recordRun(schedule.guildId, {
        status: 'skipped_guild_unavailable',
        error: 'Guild not available in bot cache',
        nextRunAt,
      });
      return;
    }

    const settings = this.deps.settingsRepo.getOrDefault(schedule.guildId);
    const lang = settings.language;

    try {
      const autoName = this.deps.i18n.t(lang, 'scheduler.autoBackupName', {
        frequency: schedule.frequency,
      });

      const result = await this.deps.backupManager.createBackup(guild, {
        name: autoName,
        type: schedule.backupType,
        categories: schedule.categories,
        createdBy: this.deps.client.user?.id ?? 'scheduler',
        language: lang,
        isAutomatic: true,
        messageOptions: { limitPerChannel: settings.messageLimitPerChannel },
      });

      // Retention cleanup
      const autoBackups = this.deps.backupRepo.listAutomaticByGuild(schedule.guildId);
      if (autoBackups.length > schedule.maxBackups) {
        const toDelete = autoBackups.slice(schedule.maxBackups);
        for (const old of toDelete) {
          await this.deps.backupManager
            .deleteBackup(schedule.guildId, old.id, 'scheduler')
            .catch(() => undefined);
        }
      }

      this.deps.scheduleRepo.recordRun(schedule.guildId, {
        status: result.metadata.status,
        error: null,
        nextRunAt,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.deps.scheduleRepo.recordRun(schedule.guildId, {
        status: 'failed',
        error: message,
        nextRunAt,
      });
      this.deps.logger.error('Automatic backup failed', {
        guildId: schedule.guildId,
        error: message,
      });

      if (settings.notificationChannelId) {
        try {
          const ch = await guild.channels.fetch(settings.notificationChannelId);
          if (ch && ch.isTextBased() && 'send' in ch) {
            const embed = new EmbedBuilder()
              .setColor(EMBED_COLORS.ERROR)
              .setTitle(this.deps.i18n.t(lang, 'scheduler.failureNotifyTitle'))
              .setDescription(
                this.deps.i18n.t(lang, 'scheduler.failureNotifyDesc', {
                  guildName: guild.name,
                  error: message,
                }),
              )
              .setTimestamp();
            await ch.send({ embeds: [embed] });
          }
        } catch {
          // Notification channel failure shouldn't crash scheduler
        }
      }
    }
  }
}
