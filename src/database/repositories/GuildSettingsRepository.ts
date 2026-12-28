import {
  DEFAULT_MAX_AUTO_BACKUPS,
  DEFAULT_MESSAGE_LIMIT,
  FULL_CATEGORIES,
  type SupportedLanguage,
} from '../../config/constants.js';
import type { GuildSettingsRecord } from '../../types/database.js';
import type { JsonDatabaseStore } from '../client.js';

export class GuildSettingsRepository {
  constructor(
    private readonly db: JsonDatabaseStore,
    private readonly defaultLanguage: SupportedLanguage = 'tr',
  ) {}

  public getOrDefault(guildId: string): GuildSettingsRecord {
    const found = this.db.data.guildSettings.find((s) => s.guildId === guildId);
    if (found) {
      return structuredClone(found);
    }

    return {
      guildId,
      language: this.defaultLanguage,
      defaultBackupType: 'full',
      defaultCategories: [...FULL_CATEGORIES],
      messageLimitPerChannel: DEFAULT_MESSAGE_LIMIT,
      maxAutoBackups: DEFAULT_MAX_AUTO_BACKUPS,
      notificationChannelId: null,
      allowedRoleIds: [],
      updatedAt: new Date().toISOString(),
    };
  }

  public upsert(
    guildId: string,
    patch: Partial<Omit<GuildSettingsRecord, 'guildId' | 'updatedAt'>>,
  ): GuildSettingsRecord {
    const current = this.getOrDefault(guildId);
    const updated: GuildSettingsRecord = {
      ...current,
      ...patch,
      guildId,
      updatedAt: new Date().toISOString(),
    };

    const idx = this.db.data.guildSettings.findIndex((s) => s.guildId === guildId);
    if (idx >= 0) {
      this.db.data.guildSettings[idx] = updated;
    } else {
      this.db.data.guildSettings.push(updated);
    }
    this.db.save();
    return structuredClone(updated);
  }
}
