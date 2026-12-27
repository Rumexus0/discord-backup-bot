import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ChannelType, OverwriteType, StickerFormatType } from 'discord.js';
import { afterEach, describe, expect, it } from 'vitest';
import { createDefaultBackupRegistry } from '../src/backup/categories/index.js';
import { BackupComparator } from '../src/core/BackupComparator.js';
import { BackupManager } from '../src/core/BackupManager.js';
import { BackupValidator } from '../src/core/BackupValidator.js';
import { RestoreManager } from '../src/core/RestoreManager.js';
import { DatabaseClient } from '../src/database/client.js';
import { AuditLogRepository } from '../src/database/repositories/AuditLogRepository.js';
import { BackupRepository } from '../src/database/repositories/BackupRepository.js';
import { JobHistoryRepository } from '../src/database/repositories/JobHistoryRepository.js';
import { LoggingService } from '../src/services/LoggingService.js';
import { createLogger } from '../src/utils/logger.js';
import { createMockGuild, type MockGuildState } from './helpers/mockGuild.js';

function makeBaseGuildState(): MockGuildState {
  return {
    id: '111111111111111111',
    name: 'Test Server',
    description: 'Backup test guild',
    roles: [
      {
        id: '111111111111111111',
        name: '@everyone',
        color: 0,
        hoist: false,
        position: 0,
        rawPosition: 0,
        permissions: 1024n,
        managed: false,
        mentionable: false,
      },
      {
        id: '222222222222222221',
        name: 'Moderator',
        color: 0x3b82f6,
        hoist: true,
        position: 2,
        rawPosition: 2,
        permissions: 8192n,
        managed: false,
        mentionable: true,
      },
      {
        id: '222222222222222222',
        name: 'BotManaged',
        color: 0,
        hoist: false,
        position: 1,
        rawPosition: 1,
        permissions: 8n,
        managed: true,
        mentionable: false,
      },
    ],
    channels: [
      {
        id: '333333333333333331',
        name: 'General',
        type: ChannelType.GuildCategory,
        parentId: null,
        position: 0,
        rawPosition: 0,
      },
      {
        id: '333333333333333332',
        name: 'chat',
        type: ChannelType.GuildText,
        parentId: '333333333333333331',
        position: 0,
        rawPosition: 0,
        topic: 'Main chat',
        overwrites: [
          {
            id: '222222222222222221',
            type: OverwriteType.Role,
            allow: 2048n,
            deny: 0n,
          },
        ],
      },
    ],
    messages: {
      '333333333333333332': [
        {
          id: '444444444444444441',
          channelId: '333333333333333332',
          content: 'Hello world',
          authorId: '555555555555555551',
          authorTag: 'alice#0001',
          authorBot: false,
          createdTimestamp: 1700000000000,
        },
        {
          id: '444444444444444442',
          channelId: '333333333333333332',
          content: 'Second message',
          authorId: '555555555555555552',
          authorTag: 'bob#0002',
          authorBot: false,
          createdTimestamp: 1700000005000,
        },
      ],
    },
    emojis: [
      {
        id: '666666666666666661',
        name: 'wave',
        animated: false,
        url: 'https://cdn.example.com/wave.png',
        roles: [],
      },
    ],
    stickers: [
      {
        id: '777777777777777771',
        name: 'hi_sticker',
        description: 'Greeting sticker',
        tags: 'hi',
        format: StickerFormatType.PNG,
        url: 'https://cdn.example.com/hi.png',
      },
    ],
    sentMessages: [],
    deletedRoleIds: [],
    deletedChannelIds: [],
    editedGuildPayloads: [],
  };
}

describe('BackupManager, Validator, Comparator, RestoreManager (Integration)', () => {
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

  async function setup() {
    tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'bkp-int-'));
    dbClient = new DatabaseClient(':memory:');
    const backupRepo = new BackupRepository(dbClient.db);
    const jobRepo = new JobHistoryRepository(dbClient.db);
    const auditRepo = new AuditLogRepository(dbClient.db);
    const logger = new LoggingService(createLogger({ level: 'error' }), auditRepo);
    const validator = new BackupValidator();
    const comparator = new BackupComparator();

    const backupManager = new BackupManager({
      backupRootDir: path.join(tmpDir, 'backups'),
      exportRootDir: path.join(tmpDir, 'exports'),
      tempRootDir: path.join(tmpDir, 'temp'),
      maxAssetSizeBytes: 1024 * 1024,
      backupRepo,
      jobRepo,
      validator,
      logger,
      fetchBuffer: async () => ({ buffer: Buffer.from('fake-png-bytes'), contentType: 'image/png' }),
    });

    const restoreManager = new RestoreManager({
      backupRepo,
      jobRepo,
      validator,
      logger,
    });

    return { tmpDir, backupRepo, jobRepo, logger, validator, comparator, backupManager, restoreManager };
  }

  it('creates a full backup, validates integrity, detects tampering, exports & imports ZIP', async () => {
    const { backupManager, validator, backupRepo } = await setup();
    const state = makeBaseGuildState();
    const guild = createMockGuild(state);

    const created = await backupManager.createBackup(guild, {
      name: 'Full Test',
      type: 'full',
      createdBy: '999999999999999999',
      language: 'en',
      messageOptions: { limitPerChannel: 50 },
    });

    expect(created.metadata.status).toBe('completed');
    expect(created.manifest.totalFiles).toBeGreaterThanOrEqual(9);

    const dbRecord = backupRepo.findByGuildAndId(state.id, created.metadata.backupId);
    expect(dbRecord).not.toBeNull();
    const validResult = await validator.validateDirectory(created.directoryPath, dbRecord);
    expect(validResult.valid).toBe(true);

    // Export -> Import round-trip
    const exported = await backupManager.exportBackupToZip(
      state.id,
      created.metadata.backupId,
      '999999999999999999',
    );
    const imported = await backupManager.importBackupFromZip(
      state.id,
      exported.zipPath,
      '999999999999999999',
      { customName: 'Imported Backup' },
    );
    expect(imported.name).toBe('Imported Backup');
    expect(imported.id).not.toBe(created.metadata.backupId);

    // Tamper detection
    await fsp.writeFile(path.join(created.directoryPath, 'roles.json'), '[]', 'utf-8');
    const tamperedResult = await validator.validateDirectory(created.directoryPath, dbRecord);
    expect(tamperedResult.valid).toBe(false);
    expect(tamperedResult.errors.some((e) => e.includes('roles.json'))).toBe(true);
  });

  it('compares two backups and reports added, removed, and modified items', async () => {
    const { backupManager, comparator } = await setup();
    const state1 = makeBaseGuildState();
    const b1 = await backupManager.createBackup(createMockGuild(state1), {
      name: 'Before',
      type: 'structure',
      createdBy: '999999999999999999',
      language: 'tr',
    });

    const state2 = makeBaseGuildState();
    state2.name = 'Renamed Server';
    state2.roles.push({
      id: '222222222222222299',
      name: 'VIP',
      color: 0xff0000,
      hoist: false,
      position: 3,
      rawPosition: 3,
      permissions: 0n,
      managed: false,
      mentionable: false,
    });
    state2.emojis = [];
    const b2 = await backupManager.createBackup(createMockGuild(state2), {
      name: 'After',
      type: 'structure',
      createdBy: '999999999999999999',
      language: 'tr',
    });

    const diff = await comparator.compare(
      b1.directoryPath,
      b1.metadata.backupId,
      b2.directoryPath,
      b2.metadata.backupId,
    );
    expect(diff.server.some((d) => d.key === 'name' && d.status === 'modified')).toBe(true);
    expect(diff.roles.some((d) => d.name === 'VIP' && d.status === 'added')).toBe(true);
    expect(diff.emojis.some((d) => d.name === ':wave:' && d.status === 'removed')).toBe(true);
    expect(diff.summary.added).toBe(1);
    expect(diff.summary.removed).toBe(1);
    expect(diff.summary.modified).toBe(1);
  });

  it('restores backup in merge and full modes and re-sends messages with attribution', async () => {
    const { backupManager, restoreManager } = await setup();
    const srcState = makeBaseGuildState();
    const bkp = await backupManager.createBackup(createMockGuild(srcState), {
      name: 'Restore Source',
      type: 'full',
      createdBy: '999999999999999999',
      language: 'en',
    });

    const targetState = makeBaseGuildState();
    targetState.roles = [targetState.roles[0]!];
    targetState.roles.push({
      id: '222222222222222288',
      name: 'ExtraRoleToRemove',
      color: 0,
      hoist: false,
      position: 1,
      rawPosition: 1,
      permissions: 0n,
      managed: false,
      mentionable: false,
    });
    targetState.channels = [];
    targetState.emojis = [];
    targetState.stickers = [];

    const report = await restoreManager.restoreBackup(createMockGuild(targetState), {
      backupId: bkp.metadata.backupId,
      mode: 'full',
      requestedBy: '999999999999999999',
      language: 'en',
      allowDestructiveDelete: true,
      restoreMessages: true,
      maxMessagesPerChannel: 50,
    });

    expect(report.status).toBe('completed');
    expect(targetState.deletedRoleIds).toContain('222222222222222288');
    expect(targetState.roles.some((r) => r.name === 'Moderator')).toBe(true);
    expect(targetState.channels.some((c) => c.name === 'chat')).toBe(true);
    expect(targetState.sentMessages).toHaveLength(2);
    expect(targetState.sentMessages[0]?.content).toContain('alice#0001');
  });

  it('isolates single-category failure as partial backup and never marks it completed', async () => {
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'bkp-part-'));
    tmpDir = tmp;
    dbClient = new DatabaseClient(':memory:');
    const backupRepo = new BackupRepository(dbClient.db);
    const jobRepo = new JobHistoryRepository(dbClient.db);
    const logger = new LoggingService(createLogger({ level: 'error' }));
    const validator = new BackupValidator();

    const registry = createDefaultBackupRegistry();
    registry.register({
      category: 'emojis',
      order: 50,
      execute: async () => {
        throw new Error('Simulated emoji API outage');
      },
    });

    const mgr = new BackupManager({
      backupRootDir: path.join(tmp, 'backups'),
      exportRootDir: path.join(tmp, 'exports'),
      tempRootDir: path.join(tmp, 'temp'),
      maxAssetSizeBytes: 1024 * 1024,
      backupRepo,
      jobRepo,
      validator,
      logger,
      registry,
    });

    const res = await mgr.createBackup(createMockGuild(makeBaseGuildState()), {
      name: 'Partial Test',
      type: 'custom',
      categories: ['server', 'roles', 'emojis'],
      createdBy: '999999999999999999',
      language: 'en',
    });

    expect(res.metadata.status).toBe('partial');
    expect(res.metadata.categoryResults.find((r) => r.category === 'emojis')?.success).toBe(false);
    expect(res.metadata.categoryResults.find((r) => r.category === 'roles')?.success).toBe(true);
  });

  it('keeps metadata/manifest/SQLite totalSizeBytes consistent and rejects invalid manifest counts', async () => {
    const { backupManager, validator, backupRepo } = await setup();
    const state = makeBaseGuildState();
    const created = await backupManager.createBackup(createMockGuild(state), {
      name: 'Size Consistency Test',
      type: 'structure',
      createdBy: '999999999999999999',
      language: 'en',
    });

    const dbRecord = backupRepo.findByGuildAndId(state.id, created.metadata.backupId)!;
    expect(created.metadata.totalSizeBytes).toBe(created.manifest.totalSizeBytes);
    expect(dbRecord.sizeBytes).toBe(created.manifest.totalSizeBytes);

    // Tamper manifest totalFiles
    const manifestPath = path.join(created.directoryPath, 'manifest.json');
    const manifestObj = JSON.parse(await fsp.readFile(manifestPath, 'utf-8')) as {
      totalFiles: number;
    };
    manifestObj.totalFiles += 1;
    await fsp.writeFile(manifestPath, JSON.stringify(manifestObj, null, 2), 'utf-8');
    const invalidRes = await validator.validateDirectory(created.directoryPath, dbRecord);
    expect(invalidRes.valid).toBe(false);
    expect(invalidRes.errors.some((e) => e.includes('totalFiles mismatch'))).toBe(true);
  });

  it('cleans up finalDir if SQLite backupRepo.create throws after moving staging directory', async () => {
    const { backupManager, backupRepo, tmpDir: root } = await setup();
    const originalCreate = backupRepo.create.bind(backupRepo);
    backupRepo.create = () => {
      throw new Error('SQLITE_FULL: database or disk is full');
    };

    try {
      await expect(
        backupManager.createBackup(createMockGuild(makeBaseGuildState()), {
          name: 'DB Fail Test',
          type: 'structure',
          createdBy: '999999999999999999',
          language: 'en',
        }),
      ).rejects.toThrow('SQLITE_FULL');

      const guildBackupsDir = path.join(root, 'backups', makeBaseGuildState().id);
      const entries = await fsp.readdir(guildBackupsDir).catch(() => []);
      expect(entries).toHaveLength(0);
    } finally {
      backupRepo.create = originalCreate;
    }
  });
});
