import type Database from 'better-sqlite3';

export interface Migration {
  version: number;
  name: string;
  up: (db: Database.Database) => void;
}

export const migration001Initial: Migration = {
  version: 1,
  name: '001_initial_schema',
  up(db: Database.Database): void {
    db.exec(`
      CREATE TABLE IF NOT EXISTS backups (
        id TEXT PRIMARY KEY,
        guild_id TEXT NOT NULL,
        name TEXT NOT NULL,
        type TEXT NOT NULL CHECK(type IN ('full', 'structure', 'custom')),
        categories TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('pending', 'in_progress', 'completed', 'partial', 'failed', 'deleted')),
        size_bytes INTEGER NOT NULL DEFAULT 0,
        directory_path TEXT NOT NULL,
        manifest_checksum TEXT NOT NULL DEFAULT '',
        created_by TEXT NOT NULL,
        is_automatic INTEGER NOT NULL DEFAULT 0,
        duration_ms INTEGER NOT NULL DEFAULT 0,
        error_message TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_backups_guild_id ON backups(guild_id);
      CREATE INDEX IF NOT EXISTS idx_backups_guild_created ON backups(guild_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS guild_settings (
        guild_id TEXT PRIMARY KEY,
        language TEXT NOT NULL DEFAULT 'tr' CHECK(language IN ('tr', 'en')),
        default_backup_type TEXT NOT NULL DEFAULT 'full' CHECK(default_backup_type IN ('full', 'structure', 'custom')),
        default_categories TEXT NOT NULL,
        message_limit_per_channel INTEGER NOT NULL DEFAULT 100,
        max_auto_backups INTEGER NOT NULL DEFAULT 5,
        notification_channel_id TEXT,
        allowed_role_ids TEXT NOT NULL DEFAULT '[]',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS schedules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL UNIQUE,
        enabled INTEGER NOT NULL DEFAULT 0,
        frequency TEXT NOT NULL CHECK(frequency IN ('hourly', 'daily', 'weekly', 'custom')),
        interval_minutes INTEGER NOT NULL DEFAULT 1440,
        backup_type TEXT NOT NULL DEFAULT 'structure' CHECK(backup_type IN ('full', 'structure', 'custom')),
        categories TEXT NOT NULL,
        max_backups INTEGER NOT NULL DEFAULT 5,
        last_run_at TEXT,
        next_run_at TEXT,
        last_status TEXT,
        last_error TEXT,
        created_by TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_schedules_enabled_next ON schedules(enabled, next_run_at);

      CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        action TEXT NOT NULL,
        target_id TEXT,
        status TEXT NOT NULL CHECK(status IN ('success', 'failure', 'denied')),
        details TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_audit_guild_created ON audit_logs(guild_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS job_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        backup_id TEXT,
        job_type TEXT NOT NULL CHECK(job_type IN ('backup', 'restore', 'export', 'import', 'delete', 'auto_backup')),
        status TEXT NOT NULL CHECK(status IN ('in_progress', 'completed', 'partial', 'failed')),
        started_by TEXT NOT NULL,
        started_at TEXT NOT NULL,
        completed_at TEXT,
        duration_ms INTEGER,
        details TEXT,
        error_message TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_jobs_guild_started ON job_history(guild_id, started_at DESC);
      CREATE INDEX IF NOT EXISTS idx_jobs_status ON job_history(status);
    `);
  },
};
