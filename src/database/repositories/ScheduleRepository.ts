import {
  STRUCTURE_CATEGORIES,
  type BackupCategory,
  type BackupType,
  type ScheduleFrequency,
} from '../../config/constants.js';
import type { ScheduleRecord } from '../../types/database.js';
import type { JsonDatabaseStore } from '../client.js';

export function frequencyToMinutes(frequency: ScheduleFrequency, customMinutes?: number): number {
  switch (frequency) {
    case 'hourly':
      return 60;
    case 'daily':
      return 1440;
    case 'weekly':
      return 10080;
    case 'custom':
      return Math.max(15, customMinutes ?? 60);
  }
}

export class ScheduleRepository {
  constructor(private readonly db: JsonDatabaseStore) {}

  public findByGuild(guildId: string): ScheduleRecord | null {
    const found = this.db.data.schedules.find((s) => s.guildId === guildId);
    return found ? structuredClone(found) : null;
  }

  public listDue(nowIso: string): ScheduleRecord[] {
    return this.db.data.schedules
      .filter((s) => s.enabled && (s.nextRunAt === null || s.nextRunAt <= nowIso))
      .map((s) => structuredClone(s));
  }

  public upsert(input: {
    guildId: string;
    enabled: boolean;
    frequency: ScheduleFrequency;
    intervalMinutes?: number;
    backupType?: BackupType;
    categories?: BackupCategory[];
    maxBackups?: number;
    nextRunAt?: string | null;
    createdBy: string;
  }): ScheduleRecord {
    const existing = this.db.data.schedules.find((s) => s.guildId === input.guildId);
    const intervalMinutes = frequencyToMinutes(
      input.frequency,
      input.intervalMinutes ?? existing?.intervalMinutes,
    );
    const backupType = input.backupType ?? existing?.backupType ?? 'structure';
    const categories = input.categories ?? existing?.categories ?? [...STRUCTURE_CATEGORIES];
    const maxBackups = input.maxBackups ?? existing?.maxBackups ?? 5;
    const now = new Date();
    const nextRunAt =
      input.nextRunAt !== undefined
        ? input.nextRunAt
        : input.enabled
          ? new Date(now.getTime() + intervalMinutes * 60_000).toISOString()
          : null;
    const updatedAt = now.toISOString();

    if (existing) {
      existing.enabled = input.enabled;
      existing.frequency = input.frequency;
      existing.intervalMinutes = intervalMinutes;
      existing.backupType = backupType;
      existing.categories = [...categories];
      existing.maxBackups = maxBackups;
      existing.nextRunAt = nextRunAt;
      existing.updatedAt = updatedAt;
      this.db.save();
      return structuredClone(existing);
    }

    const id = this.db.data.nextScheduleId;
    this.db.data.nextScheduleId += 1;
    const created: ScheduleRecord = {
      id,
      guildId: input.guildId,
      enabled: input.enabled,
      frequency: input.frequency,
      intervalMinutes,
      backupType,
      categories: [...categories],
      maxBackups,
      lastRunAt: null,
      nextRunAt,
      lastStatus: null,
      lastError: null,
      createdBy: input.createdBy,
      updatedAt,
    };
    this.db.data.schedules.push(created);
    this.db.save();
    return structuredClone(created);
  }

  public recordRun(
    guildId: string,
    result: { status: string; error: string | null; nextRunAt: string },
  ): void {
    const existing = this.db.data.schedules.find((s) => s.guildId === guildId);
    if (!existing) {
      return;
    }
    const now = new Date().toISOString();
    existing.lastRunAt = now;
    existing.nextRunAt = result.nextRunAt;
    existing.lastStatus = result.status;
    existing.lastError = result.error;
    existing.updatedAt = now;
    this.db.save();
  }
}
