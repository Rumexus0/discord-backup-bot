import fs from 'node:fs';
import path from 'node:path';
import type {
  AuditLogRecord,
  BackupRecord,
  GuildSettingsRecord,
  JobHistoryRecord,
  ScheduleRecord,
} from '../types/database.js';

export interface JsonDatabaseData {
  schemaVersion: number;
  nextJobId: number;
  nextAuditId: number;
  nextScheduleId: number;
  backups: BackupRecord[];
  guildSettings: GuildSettingsRecord[];
  schedules: ScheduleRecord[];
  jobHistory: JobHistoryRecord[];
  auditLogs: AuditLogRecord[];
}

function createEmptyData(): JsonDatabaseData {
  return {
    schemaVersion: 1,
    nextJobId: 1,
    nextAuditId: 1,
    nextScheduleId: 1,
    backups: [],
    guildSettings: [],
    schedules: [],
    jobHistory: [],
    auditLogs: [],
  };
}

export class JsonDatabaseStore {
  public data: JsonDatabaseData;
  private readonly filePath: string | null;
  private transactionDepth = 0;

  constructor(databasePath: string) {
    this.filePath = databasePath === ':memory:' ? null : databasePath;
    this.data = this.load();
  }

  private load(): JsonDatabaseData {
    if (!this.filePath) {
      return createEmptyData();
    }

    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    if (!fs.existsSync(this.filePath)) {
      const empty = createEmptyData();
      this.writeAtomic(empty);
      return empty;
    }

    const raw = fs.readFileSync(this.filePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<JsonDatabaseData>;
    return {
      schemaVersion: typeof parsed.schemaVersion === 'number' ? parsed.schemaVersion : 1,
      nextJobId: typeof parsed.nextJobId === 'number' ? parsed.nextJobId : 1,
      nextAuditId: typeof parsed.nextAuditId === 'number' ? parsed.nextAuditId : 1,
      nextScheduleId: typeof parsed.nextScheduleId === 'number' ? parsed.nextScheduleId : 1,
      backups: Array.isArray(parsed.backups) ? parsed.backups : [],
      guildSettings: Array.isArray(parsed.guildSettings) ? parsed.guildSettings : [],
      schedules: Array.isArray(parsed.schedules) ? parsed.schedules : [],
      jobHistory: Array.isArray(parsed.jobHistory) ? parsed.jobHistory : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    };
  }

  private writeAtomic(data: JsonDatabaseData): void {
    if (!this.filePath) {
      return;
    }
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmpPath, this.filePath);
  }

  public save(): void {
    if (this.transactionDepth > 0) {
      return;
    }
    this.writeAtomic(this.data);
  }

  public transaction<T>(fn: () => T): T {
    const snapshot = structuredClone(this.data);
    this.transactionDepth += 1;
    try {
      const result = fn();
      this.transactionDepth -= 1;
      if (this.transactionDepth === 0) {
        this.writeAtomic(this.data);
      }
      return result;
    } catch (err) {
      this.transactionDepth -= 1;
      this.data = snapshot;
      throw err;
    }
  }
}

export class DatabaseClient {
  public readonly db: JsonDatabaseStore;

  constructor(databasePath: string) {
    this.db = new JsonDatabaseStore(databasePath);
  }

  public transaction<T>(fn: () => T): T {
    return this.db.transaction(fn);
  }

  public recoverStaleJobs(): number {
    const now = new Date().toISOString();
    let changes = 0;
    for (const job of this.db.data.jobHistory) {
      if (job.status === 'in_progress') {
        job.status = 'failed';
        job.completedAt = now;
        job.errorMessage = 'Recovered after unexpected restart';
        changes += 1;
      }
    }
    if (changes > 0) {
      this.db.save();
    }
    return changes;
  }

  public close(): void {
    this.db.save();
  }
}
