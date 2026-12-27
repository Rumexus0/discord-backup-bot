import type Database from 'better-sqlite3';
import type { BackupCategory, BackupStatus, BackupType } from '../../config/constants.js';
import type { BackupRecord } from '../../types/database.js';

interface BackupRow {
  id: string;
  guild_id: string;
  name: string;
  type: BackupType;
  categories: string;
  status: BackupStatus;
  size_bytes: number;
  directory_path: string;
  manifest_checksum: string;
  created_by: string;
  is_automatic: number;
  duration_ms: number;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

function mapRow(row: BackupRow): BackupRecord {
  return {
    id: row.id,
    guildId: row.guild_id,
    name: row.name,
    type: row.type,
    categories: JSON.parse(row.categories) as BackupCategory[],
    status: row.status,
    sizeBytes: row.size_bytes,
    directoryPath: row.directory_path,
    manifestChecksum: row.manifest_checksum,
    createdBy: row.created_by,
    isAutomatic: row.is_automatic === 1,
    durationMs: row.duration_ms,
    errorMessage: row.error_message,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class BackupRepository {
  constructor(private readonly db: Database.Database) {}

  public create(record: Omit<BackupRecord, 'updatedAt'>): BackupRecord {
    const updatedAt = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO backups (
          id, guild_id, name, type, categories, status, size_bytes,
          directory_path, manifest_checksum, created_by, is_automatic,
          duration_ms, error_message, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        record.id,
        record.guildId,
        record.name,
        record.type,
        JSON.stringify(record.categories),
        record.status,
        record.sizeBytes,
        record.directoryPath,
        record.manifestChecksum,
        record.createdBy,
        record.isAutomatic ? 1 : 0,
        record.durationMs,
        record.errorMessage,
        record.createdAt,
        updatedAt,
      );
    return { ...record, updatedAt };
  }

  public findById(id: string): BackupRecord | null {
    const row = this.db
      .prepare(`SELECT * FROM backups WHERE id = ? AND status != 'deleted'`)
      .get(id) as BackupRow | undefined;
    return row ? mapRow(row) : null;
  }

  public findByGuildAndId(guildId: string, id: string): BackupRecord | null {
    const row = this.db
      .prepare(`SELECT * FROM backups WHERE guild_id = ? AND id = ? AND status != 'deleted'`)
      .get(guildId, id) as BackupRow | undefined;
    return row ? mapRow(row) : null;
  }

  public listByGuild(guildId: string, limit = 50): BackupRecord[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM backups
         WHERE guild_id = ? AND status != 'deleted'
         ORDER BY created_at DESC
         LIMIT ?`,
      )
      .all(guildId, limit) as BackupRow[];
    return rows.map(mapRow);
  }

  public listAutomaticByGuild(guildId: string): BackupRecord[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM backups
         WHERE guild_id = ? AND is_automatic = 1 AND status != 'deleted'
         ORDER BY created_at DESC`,
      )
      .all(guildId) as BackupRow[];
    return rows.map(mapRow);
  }

  public markDeleted(id: string): boolean {
    const res = this.db
      .prepare(`UPDATE backups SET status = 'deleted', updated_at = ? WHERE id = ?`)
      .run(new Date().toISOString(), id);
    return res.changes > 0;
  }

  public hardDelete(id: string): boolean {
    const res = this.db.prepare(`DELETE FROM backups WHERE id = ?`).run(id);
    return res.changes > 0;
  }
}
