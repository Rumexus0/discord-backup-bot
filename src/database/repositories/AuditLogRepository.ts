import type { AuditLogRecord } from '../../types/database.js';
import type { JsonDatabaseStore } from '../client.js';

export class AuditLogRepository {
  constructor(private readonly db: JsonDatabaseStore) {}

  public log(entry: Omit<AuditLogRecord, 'id' | 'createdAt'>): AuditLogRecord {
    const id = this.db.data.nextAuditId;
    this.db.data.nextAuditId += 1;
    const record: AuditLogRecord = {
      id,
      ...entry,
      createdAt: new Date().toISOString(),
    };
    this.db.data.auditLogs.push(record);
    this.db.save();
    return structuredClone(record);
  }

  public listByGuild(guildId: string, limit = 50): AuditLogRecord[] {
    return this.db.data.auditLogs
      .filter((a) => a.guildId === guildId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map((a) => structuredClone(a));
  }
}
