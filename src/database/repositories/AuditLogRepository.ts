import type Database from 'better-sqlite3';
import type { AuditLogRecord } from '../../types/database.js';

interface AuditRow {
  id: number;
  guild_id: string;
  user_id: string;
  action: string;
  target_id: string | null;
  status: 'success' | 'failure' | 'denied';
  details: string | null;
  created_at: string;
}

export class AuditLogRepository {
  constructor(private readonly db: Database.Database) {}

  public log(entry: Omit<AuditLogRecord, 'id' | 'createdAt'>): AuditLogRecord {
    const createdAt = new Date().toISOString();
    const res = this.db
      .prepare(
        `INSERT INTO audit_logs (guild_id, user_id, action, target_id, status, details, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        entry.guildId,
        entry.userId,
        entry.action,
        entry.targetId,
        entry.status,
        entry.details,
        createdAt,
      );
    return {
      id: Number(res.lastInsertRowid),
      ...entry,
      createdAt,
    };
  }

  public listByGuild(guildId: string, limit = 50): AuditLogRecord[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM audit_logs WHERE guild_id = ? ORDER BY created_at DESC LIMIT ?`,
      )
      .all(guildId, limit) as AuditRow[];

    return rows.map((r) => ({
      id: r.id,
      guildId: r.guild_id,
      userId: r.user_id,
      action: r.action,
      targetId: r.target_id,
      status: r.status,
      details: r.details,
      createdAt: r.created_at,
    }));
  }
}
