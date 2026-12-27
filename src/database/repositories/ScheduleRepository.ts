import type Database from 'better-sqlite3';
import {
  STRUCTURE_CATEGORIES,
  type BackupCategory,
  type BackupType,
  type ScheduleFrequency,
} from '../../config/constants.js';
import type { ScheduleRecord } from '../../types/database.js';

interface ScheduleRow {
  id: number;
  guild_id: string;
  enabled: number;
  frequency: ScheduleFrequency;
  interval_minutes: number;
  backup_type: BackupType;
  categories: string;
  max_backups: number;
  last_run_at: string | null;
  next_run_at: string | null;
  last_status: string | null;
  last_error: string | null;
  created_by: string;
  updated_at: string;
}

function mapRow(row: ScheduleRow): ScheduleRecord {
  return {
    id: row.id,
    guildId: row.guild_id,
    enabled: row.enabled === 1,
    frequency: row.frequency,
    intervalMinutes: row.interval_minutes,
    backupType: row.backup_type,
    categories: JSON.parse(row.categories) as BackupCategory[],
    maxBackups: row.max_backups,
    lastRunAt: row.last_run_at,
    nextRunAt: row.next_run_at,
    lastStatus: row.last_status,
    lastError: row.last_error,
    createdBy: row.created_by,
    updatedAt: row.updated_at,
  };
}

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
  constructor(private readonly db: Database.Database) {}

  public findByGuild(guildId: string): ScheduleRecord | null {
    const row = this.db
      .prepare(`SELECT * FROM schedules WHERE guild_id = ?`)
      .get(guildId) as ScheduleRow | undefined;
    return row ? mapRow(row) : null;
  }

  public listDue(nowIso: string): ScheduleRecord[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM schedules
         WHERE enabled = 1 AND (next_run_at IS NULL OR next_run_at <= ?)`,
      )
      .all(nowIso) as ScheduleRow[];
    return rows.map(mapRow);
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
    const existing = this.findByGuild(input.guildId);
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

    this.db
      .prepare(
        `INSERT INTO schedules (
          guild_id, enabled, frequency, interval_minutes, backup_type,
          categories, max_backups, last_run_at, next_run_at, last_status,
          last_error, created_by, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(guild_id) DO UPDATE SET
          enabled = excluded.enabled,
          frequency = excluded.frequency,
          interval_minutes = excluded.interval_minutes,
          backup_type = excluded.backup_type,
          categories = excluded.categories,
          max_backups = excluded.max_backups,
          next_run_at = excluded.next_run_at,
          updated_at = excluded.updated_at`,
      )
      .run(
        input.guildId,
        input.enabled ? 1 : 0,
        input.frequency,
        intervalMinutes,
        backupType,
        JSON.stringify(categories),
        maxBackups,
        existing?.lastRunAt ?? null,
        nextRunAt,
        existing?.lastStatus ?? null,
        existing?.lastError ?? null,
        input.createdBy,
        updatedAt,
      );

    return this.findByGuild(input.guildId)!;
  }

  public recordRun(
    guildId: string,
    result: { status: string; error: string | null; nextRunAt: string },
  ): void {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE schedules
         SET last_run_at = ?, next_run_at = ?, last_status = ?, last_error = ?, updated_at = ?
         WHERE guild_id = ?`,
      )
      .run(now, result.nextRunAt, result.status, result.error, now, guildId);
  }
}
