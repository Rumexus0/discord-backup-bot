import type Database from 'better-sqlite3';
import type { JobHistoryRecord } from '../../types/database.js';

interface JobRow {
  id: number;
  guild_id: string;
  backup_id: string | null;
  job_type: JobHistoryRecord['jobType'];
  status: JobHistoryRecord['status'];
  started_by: string;
  started_at: string;
  completed_at: string | null;
  duration_ms: number | null;
  details: string | null;
  error_message: string | null;
}

export class JobHistoryRepository {
  constructor(private readonly db: Database.Database) {}

  public start(input: {
    guildId: string;
    backupId?: string | null;
    jobType: JobHistoryRecord['jobType'];
    startedBy: string;
    details?: string | null;
  }): number {
    const startedAt = new Date().toISOString();
    const res = this.db
      .prepare(
        `INSERT INTO job_history (guild_id, backup_id, job_type, status, started_by, started_at, details)
         VALUES (?, ?, ?, 'in_progress', ?, ?, ?)`,
      )
      .run(
        input.guildId,
        input.backupId ?? null,
        input.jobType,
        input.startedBy,
        startedAt,
        input.details ?? null,
      );
    return Number(res.lastInsertRowid);
  }

  public finish(
    id: number,
    input: {
      status: Exclude<JobHistoryRecord['status'], 'in_progress'>;
      backupId?: string | null;
      durationMs: number;
      details?: string | null;
      errorMessage?: string | null;
    },
  ): void {
    this.db
      .prepare(
        `UPDATE job_history
         SET status = ?,
             backup_id = COALESCE(?, backup_id),
             completed_at = ?,
             duration_ms = ?,
             details = COALESCE(?, details),
             error_message = ?
         WHERE id = ?`,
      )
      .run(
        input.status,
        input.backupId ?? null,
        new Date().toISOString(),
        input.durationMs,
        input.details ?? null,
        input.errorMessage ?? null,
        id,
      );
  }

  public listByGuild(guildId: string, limit = 50): JobHistoryRecord[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM job_history WHERE guild_id = ? ORDER BY started_at DESC LIMIT ?`,
      )
      .all(guildId, limit) as JobRow[];

    return rows.map((r) => ({
      id: r.id,
      guildId: r.guild_id,
      backupId: r.backup_id,
      jobType: r.job_type,
      status: r.status,
      startedBy: r.started_by,
      startedAt: r.started_at,
      completedAt: r.completed_at,
      durationMs: r.duration_ms,
      details: r.details,
      errorMessage: r.error_message,
    }));
  }
}
