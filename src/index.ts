import { Client, GatewayIntentBits } from 'discord.js';
import { loadConfig } from './config/environment.js';
import { BackupComparator } from './core/BackupComparator.js';
import { BackupManager } from './core/BackupManager.js';
import { BackupScheduler } from './core/BackupScheduler.js';
import { BackupValidator } from './core/BackupValidator.js';
import { RestoreManager } from './core/RestoreManager.js';
import { DatabaseClient } from './database/client.js';
import { AuditLogRepository } from './database/repositories/AuditLogRepository.js';
import { BackupRepository } from './database/repositories/BackupRepository.js';
import { GuildSettingsRepository } from './database/repositories/GuildSettingsRepository.js';
import { JobHistoryRepository } from './database/repositories/JobHistoryRepository.js';
import { ScheduleRepository } from './database/repositories/ScheduleRepository.js';
import { registerInteractionCreateEvent } from './events/interactionCreate.js';
import { registerMessageCreateEvent } from './events/messageCreate.js';
import { registerReadyEvent } from './events/ready.js';
import { I18nService } from './services/I18nService.js';
import { LoggingService } from './services/LoggingService.js';
import { PermissionService } from './services/PermissionService.js';
import { FileManager } from './storage/FileManager.js';
import { createLogger } from './utils/logger.js';

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  FileManager.ensureDirSync(config.backupPath);
  FileManager.ensureDirSync(config.exportPath);
  FileManager.ensureDirSync(config.tempPath);
  FileManager.ensureDirSync(config.logPath);

  const rawLogger = createLogger({ level: config.logLevel, logDir: config.logPath });
  const db = new DatabaseClient(config.databasePath);
  const auditRepo = new AuditLogRepository(db.db);
  const backupRepo = new BackupRepository(db.db);
  const settingsRepo = new GuildSettingsRepository(db.db, config.defaultLanguage);
  const scheduleRepo = new ScheduleRepository(db.db);
  const jobRepo = new JobHistoryRepository(db.db);

  const logger = new LoggingService(rawLogger, auditRepo);
  const i18n = new I18nService(config.defaultLanguage);
  const permissions = new PermissionService(config.ownerIds);
  const validator = new BackupValidator();
  const comparator = new BackupComparator();

  const backupManager = new BackupManager({
    backupRootDir: config.backupPath,
    exportRootDir: config.exportPath,
    tempRootDir: config.tempPath,
    maxAssetSizeBytes: config.maxAssetSizeBytes,
    defaultMessageLimit: config.maxMessageLimit,
    backupRepo,
    jobRepo,
    validator,
    logger,
  });

  const restoreManager = new RestoreManager({
    backupRepo,
    jobRepo,
    validator,
    logger,
  });

  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildEmojisAndStickers,
    ],
  });

  const scheduler = new BackupScheduler({
    client,
    backupManager,
    backupRepo,
    scheduleRepo,
    settingsRepo,
    i18n,
    logger,
  });

  registerReadyEvent(client, { logger, db, scheduler });
  const commandCtx = {
    config,
    i18n,
    logger,
    permissions,
    backupRepo,
    settingsRepo,
    scheduleRepo,
    backupManager,
    restoreManager,
    validator,
    comparator,
  };
  registerInteractionCreateEvent(client, commandCtx);
  registerMessageCreateEvent(client, commandCtx);

  const shutdown = async (signal: string): Promise<void> => {
    logger.info('Shutting down bot', { signal });
    scheduler.stop();
    await client.destroy();
    db.close();
    process.exit(0);
  };

  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));

  if (!config.discordToken) {
    logger.error('DISCORD_TOKEN is missing. Configure .env and restart.');
    db.close();
    process.exitCode = 1;
    return;
  }

  await client.login(config.discordToken);
}

bootstrap().catch((err) => {
  console.error('Fatal startup error:', err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
