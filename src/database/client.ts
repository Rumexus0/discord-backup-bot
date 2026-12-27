import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { runMigrations } from './migrations/index.js';

export class DatabaseClient {
  public readonly db: Database.Database;

  constructor(databasePath: string) {
    if (databasePath !== ':memory:') {
      fs.mkdirSync(path.dirname(databasePath), { recursive: true });
    }
    this.db = new Database(databasePath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.db.pragma('busy_timeout = 5000');
    runMigrations(this.db);
  }

  public transaction<T>(fn: () => T): T {
    return this.db.transaction(fn)();
  }

  public recoverStaleJobs(): number {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `UPDATE job_history
         SET status = 'failed',
             completed_at = ?,
             error_message = 'Recovered after unexpected restart'
         WHERE status = 'in_progress'`,
      )
      .run(now);
    return res.changes;
  }

  public close(): void {
    this.db.close();
  }
}
