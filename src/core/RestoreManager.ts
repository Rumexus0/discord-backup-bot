import type { Guild } from 'discord.js';
import { DEFAULT_MESSAGE_LIMIT, type BackupCategory } from '../config/constants.js';
import type { BackupRepository } from '../database/repositories/BackupRepository.js';
import type { JobHistoryRepository } from '../database/repositories/JobHistoryRepository.js';
import {
  createDefaultRestoreRegistry,
  type RestoreHandlerRegistry,
} from '../restore/handlers/index.js';
import type { RestoreContext } from '../restore/handlers/types.js';
import type { LoggingService } from '../services/LoggingService.js';
import type { ProgressService } from '../services/ProgressService.js';
import type { RestoreCategoryReport, RestoreOptions, RestoreReport } from '../types/restore.js';
import { AppError, ErrorCategory } from '../utils/errors.js';
import { sanitizeId } from '../utils/helpers.js';
import type { BackupValidator } from './BackupValidator.js';

export class RestoreManager {
  constructor(
    private readonly deps: {
      backupRepo: BackupRepository;
      jobRepo: JobHistoryRepository;
      validator: BackupValidator;
      logger: LoggingService;
      registry?: RestoreHandlerRegistry;
    },
  ) {}

  private get registry(): RestoreHandlerRegistry {
    return this.deps.registry ?? createDefaultRestoreRegistry();
  }

  public async restoreBackup(
    guild: Guild,
    options: RestoreOptions,
    progress?: ProgressService,
  ): Promise<RestoreReport> {
    const guildId = sanitizeId(guild.id, 'guildId');
    const backupId = sanitizeId(options.backupId, 'backupId');

    const record = this.deps.backupRepo.findByGuildAndId(guildId, backupId);
    if (!record) {
      throw new AppError(
        ErrorCategory.VALIDATION,
        'BACKUP_NOT_FOUND',
        `Backup ${backupId} not found for guild ${guildId}`,
      );
    }

    const validation = await this.deps.validator.validateDirectory(record.directoryPath, record);
    if (!validation.valid) {
      throw new AppError(
        ErrorCategory.VALIDATION,
        'BACKUP_VALIDATION_FAILED',
        `Backup validation failed: ${validation.errors.join('; ')}`,
      );
    }

    const startedAt = new Date().toISOString();
    const startTime = Date.now();

    const availableCategories = new Set<BackupCategory>(record.categories);
    const requestedCategories =
      options.mode === 'selective' && options.categories && options.categories.length > 0
        ? options.categories.filter((c) => availableCategories.has(c))
        : [...record.categories];

    const jobId = this.deps.jobRepo.start({
      guildId,
      backupId,
      jobType: 'restore',
      startedBy: options.requestedBy,
      details: JSON.stringify({ mode: options.mode, categories: requestedCategories }),
    });

    const ctx: RestoreContext = {
      guild,
      backupDir: record.directoryPath,
      mode: options.mode,
      language: options.language,
      allowDestructiveDelete: Boolean(options.allowDestructiveDelete),
      restoreMessages: Boolean(options.restoreMessages),
      maxMessagesPerChannel: options.maxMessagesPerChannel ?? DEFAULT_MESSAGE_LIMIT,
      idMaps: {
        roles: new Map(),
        channels: new Map(),
        threads: new Map(),
      },
      createdChannelIds: new Set(),
      channelsHandlerRan: false,
      retryableFailures: [],
    };

    const reports: RestoreCategoryReport[] = [];
    const orderedHandlers = this.registry.getOrdered(requestedCategories);

    for (const handler of orderedHandlers) {
      await progress?.update(handler.category, 'in_progress');
      const catStart = Date.now();
      try {
        const res = await handler.execute(ctx);
        reports.push({
          category: handler.category,
          durationMs: Date.now() - catStart,
          ...res,
        });
        await progress?.update(
          handler.category,
          res.failed > 0 && res.succeeded === 0 ? 'failed' : 'completed',
          `${res.succeeded}/${res.attempted}`,
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        reports.push({
          category: handler.category,
          attempted: 0,
          succeeded: 0,
          skipped: 0,
          failed: 1,
          warnings: [],
          errors: [message],
          durationMs: Date.now() - catStart,
        });
        await progress?.update(handler.category, 'failed', message);
      }
    }

    const totalSucceeded = reports.reduce((acc, r) => acc + r.succeeded, 0);
    const totalFailed = reports.reduce((acc, r) => acc + r.failed, 0);
    const status: RestoreReport['status'] =
      totalFailed === 0 ? 'completed' : totalSucceeded > 0 ? 'partial' : 'failed';

    const completedAt = new Date().toISOString();
    const durationMs = Date.now() - startTime;

    this.deps.jobRepo.finish(jobId, {
      status,
      durationMs,
      errorMessage: totalFailed > 0 ? `${totalFailed} restore items failed` : null,
    });

    this.deps.logger.audit({
      guildId,
      userId: options.requestedBy,
      action: 'backup.restore',
      targetId: backupId,
      status: status === 'failed' ? 'failure' : 'success',
      details: { mode: options.mode, totalSucceeded, totalFailed },
    });

    return {
      backupId,
      guildId,
      mode: options.mode,
      categories: requestedCategories,
      status,
      startedAt,
      completedAt,
      durationMs,
      reports,
      apiLimitations: [
        'Original message IDs and timestamps cannot be restored.',
        'Messages are re-sent by the bot with author attribution.',
        'Managed roles and roles above the bot cannot be edited.',
      ],
      retryableFailures: ctx.retryableFailures,
    };
  }
}
