import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ChannelType, Collection, type Client } from 'discord.js';
import { afterEach, describe, expect, it } from 'vitest';
import { BackupManager } from '../src/core/BackupManager.js';
import { BackupScheduler } from '../src/core/BackupScheduler.js';
import { BackupValidator } from '../src/core/BackupValidator.js';
import { DatabaseClient } from '../src/database/client.js';
import { BackupRepository } from '../src/database/repositories/BackupRepository.js';
import { GuildSettingsRepository } from '../src/database/repositories/GuildSettingsRepository.js';
import { JobHistoryRepository } from '../src/database/repositories/JobHistoryRepository.js';
import { ScheduleRepository } from '../src/database/repositories/ScheduleRepository.js';
import { I18nService } from '../src/services/I18nService.js';
import { LoggingService } from '../src/services/LoggingService.js';
import { createLogger } from '../src/utils/logger.js';
import { createMockGuild } from './helpers/mockGuild.js';

describe('BackupScheduler', () => {
  let tmpDir: string | undefined;
  let dbClient: DatabaseClient | undefined;

  afterEach(async () => {
    dbClient?.close();
    dbClient = undefined;
    if (tmpDir) {
      await fsp.rm(tmpDir, { recursive: true, force: true });
      tmpDir = undefined;
    }
  });

  it('executes due automatic backups and enforces retention limit', async () => {
    tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'bkp-sched-'));
    dbClient = new DatabaseClient(':memory:');
    const backupRepo = new BackupRepository(dbClient.db);
    const jobRepo = new JobHistoryRepository(dbClient.db);
    const scheduleRepo = new ScheduleRepository(dbClient.db);
    const settingsRepo = new GuildSettingsRepository(dbClient.db, 'en');
    const logger = new LoggingService(createLogger({ level: 'error' }));
    const i18n = new I18nService('en');
    const validator = new BackupValidator();

    const backupManager = new BackupManager({
      backupRootDir: path.join(tmpDir, 'backups'),
      exportRootDir: path.join(tmpDir, 'exports'),
      tempRootDir: path.join(tmpDir, 'temp'),
      maxAssetSizeBytes: 1024 * 1024,
      backupRepo,
      jobRepo,
      validator,
      logger,
    });

    const guild = createMockGuild({
      id: '111111111111111111',
      name: 'Auto Guild',
      description: null,
      roles: [],
      channels: [
        {
          id: '333333333333333331',
          name: 'general',
          type: ChannelType.GuildText,
          parentId: null,
          position: 0,
          rawPosition: 0,
        },
      ],
      messages: {},
      emojis: [],
      stickers: [],
      sentMessages: [],
      deletedRoleIds: [],
      deletedChannelIds: [],
      editedGuildPayloads: [],
    });

    const mockClient = {
      user: { id: '888888888888888888' },
      guilds: { cache: new Collection([['111111111111111111', guild]]) },
    } as unknown as Client;

    scheduleRepo.upsert({
      guildId: '111111111111111111',
      enabled: true,
      frequency: 'hourly',
      backupType: 'custom',
      categories: ['server', 'channels'],
      maxBackups: 1,
      nextRunAt: '2020-01-01T00:00:00.000Z',
      createdBy: '999999999999999999',
    });

    const scheduler = new BackupScheduler({
      client: mockClient,
      backupManager,
      backupRepo,
      scheduleRepo,
      settingsRepo,
      i18n,
      logger,
    });

    // Run twice by forcing nextRunAt to past
    expect(await scheduler.tick(new Date('2026-01-01T00:00:00.000Z'))).toBe(1);
    scheduleRepo.upsert({
      guildId: '111111111111111111',
      enabled: true,
      frequency: 'hourly',
      backupType: 'custom',
      categories: ['server', 'channels'],
      maxBackups: 1,
      nextRunAt: '2020-01-01T00:00:00.000Z',
      createdBy: '999999999999999999',
    });
    expect(await scheduler.tick(new Date('2026-01-01T01:00:00.000Z'))).toBe(1);

    const autos = backupRepo.listAutomaticByGuild('111111111111111111');
    expect(autos).toHaveLength(1);
  });
});
