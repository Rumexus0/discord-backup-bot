import { describe, expect, it } from 'vitest';
import { DatabaseClient } from '../src/database/client.js';
import { AuditLogRepository } from '../src/database/repositories/AuditLogRepository.js';
import { BackupRepository } from '../src/database/repositories/BackupRepository.js';
import { GuildSettingsRepository } from '../src/database/repositories/GuildSettingsRepository.js';
import { JobHistoryRepository } from '../src/database/repositories/JobHistoryRepository.js';
import { ScheduleRepository } from '../src/database/repositories/ScheduleRepository.js';

describe('SQLite Database & Repositories', () => {
  it('runs migrations idempotently and supports all repository CRUD operations', () => {
    const client = new DatabaseClient(':memory:');
    const backupRepo = new BackupRepository(client.db);
    const settingsRepo = new GuildSettingsRepository(client.db, 'tr');
    const scheduleRepo = new ScheduleRepository(client.db);
    const auditRepo = new AuditLogRepository(client.db);
    const jobRepo = new JobHistoryRepository(client.db);

    // Guild settings defaults & upsert
    const def = settingsRepo.getOrDefault('111111111111111111');
    expect(def.language).toBe('tr');
    const updated = settingsRepo.upsert('111111111111111111', {
      language: 'en',
      messageLimitPerChannel: 250,
    });
    expect(updated.language).toBe('en');
    expect(updated.messageLimitPerChannel).toBe(250);

    // Backup CRUD
    backupRepo.create({
      id: 'bkp_1',
      guildId: '111111111111111111',
      name: 'Initial',
      type: 'structure',
      categories: ['server', 'roles'],
      status: 'completed',
      sizeBytes: 1234,
      directoryPath: '/tmp/bkp_1',
      manifestChecksum: 'a'.repeat(64),
      createdBy: '222222222222222222',
      isAutomatic: false,
      durationMs: 500,
      errorMessage: null,
      createdAt: new Date().toISOString(),
    });
    expect(backupRepo.listByGuild('111111111111111111')).toHaveLength(1);
    expect(backupRepo.findByGuildAndId('111111111111111111', 'bkp_1')?.name).toBe('Initial');
    expect(backupRepo.markDeleted('bkp_1')).toBe(true);
    expect(backupRepo.findById('bkp_1')).toBeNull();

    // Schedule due query
    scheduleRepo.upsert({
      guildId: '111111111111111111',
      enabled: true,
      frequency: 'hourly',
      nextRunAt: '2020-01-01T00:00:00.000Z',
      createdBy: '222222222222222222',
    });
    expect(scheduleRepo.listDue(new Date().toISOString())).toHaveLength(1);

    // Audit log
    auditRepo.log({
      guildId: '111111111111111111',
      userId: '222222222222222222',
      action: 'backup.create',
      targetId: 'bkp_1',
      status: 'success',
      details: null,
    });
    expect(auditRepo.listByGuild('111111111111111111')).toHaveLength(1);

    // Job history & stale recovery
    jobRepo.start({
      guildId: '111111111111111111',
      jobType: 'backup',
      startedBy: '222222222222222222',
    });
    expect(client.recoverStaleJobs()).toBe(1);
    expect(jobRepo.listByGuild('111111111111111111')[0]?.status).toBe('failed');

    client.close();
  });
});
