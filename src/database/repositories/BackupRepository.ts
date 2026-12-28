import type { BackupRecord } from '../../types/database.js';
import type { JsonDatabaseStore } from '../client.js';

export class BackupRepository {
  constructor(private readonly db: JsonDatabaseStore) {}

  public create(record: Omit<BackupRecord, 'updatedAt'>): BackupRecord {
    const updatedAt = new Date().toISOString();
    const full: BackupRecord = {
      ...record,
      categories: [...record.categories],
      updatedAt,
    };
    this.db.data.backups.push(full);
    this.db.save();
    return structuredClone(full);
  }

  public findById(id: string): BackupRecord | null {
    const found = this.db.data.backups.find((b) => b.id === id && b.status !== 'deleted');
    return found ? structuredClone(found) : null;
  }

  public findByGuildAndId(guildId: string, id: string): BackupRecord | null {
    const found = this.db.data.backups.find(
      (b) => b.guildId === guildId && b.id === id && b.status !== 'deleted',
    );
    return found ? structuredClone(found) : null;
  }

  public listByGuild(guildId: string, limit = 50): BackupRecord[] {
    return this.db.data.backups
      .filter((b) => b.guildId === guildId && b.status !== 'deleted')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map((b) => structuredClone(b));
  }

  public listAutomaticByGuild(guildId: string): BackupRecord[] {
    return this.db.data.backups
      .filter((b) => b.guildId === guildId && b.isAutomatic && b.status !== 'deleted')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((b) => structuredClone(b));
  }

  public markDeleted(id: string): boolean {
    const found = this.db.data.backups.find((b) => b.id === id);
    if (!found) {
      return false;
    }
    found.status = 'deleted';
    found.updatedAt = new Date().toISOString();
    this.db.save();
    return true;
  }

  public hardDelete(id: string): boolean {
    const before = this.db.data.backups.length;
    this.db.data.backups = this.db.data.backups.filter((b) => b.id !== id);
    const changed = this.db.data.backups.length < before;
    if (changed) {
      this.db.save();
    }
    return changed;
  }
}
