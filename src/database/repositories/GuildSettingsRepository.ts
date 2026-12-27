import type Database from 'better-sqlite3';
import {
  DEFAULT_MAX_AUTO_BACKUPS,
  DEFAULT_MESSAGE_LIMIT,
  FULL_CATEGORIES,
  type BackupCategory,
  type BackupType,
  type SupportedLanguage,
} from '../../config/constants.js';
import type { GuildSettingsRecord } from '../../types/database.js';

interface GuildSettingsRow {
  guild_id: string;
  language: SupportedLanguage;
  default_backup_type: BackupType;
  default_categories: string;
  message_limit_per_channel: number;
  max_auto_backups: number;
  notification_channel_id: string | null;
  allowed_role_ids: string;
  updated_at: string;
}

function mapRow(row: GuildSettingsRow): GuildSettingsRecord {
  return {
    guildId: row.guild_id,
    language: row.language,
    defaultBackupType: row.default_backup_type,
    defaultCategories: JSON.parse(row.default_categories) as BackupCategory[],
    messageLimitPerChannel: row.message_limit_per_channel,
    maxAutoBackups: row.max_auto_backups,
    notificationChannelId: row.notification_channel_id,
    allowedRoleIds: JSON.parse(row.allowed_role_ids) as string[],
    updatedAt: row.updated_at,
  };
}

export class GuildSettingsRepository {
  constructor(
    private readonly db: Database.Database,
    private readonly defaultLanguage: SupportedLanguage = 'tr',
  ) {}

  public getOrDefault(guildId: string): GuildSettingsRecord {
    const row = this.db
      .prepare(`SELECT * FROM guild_settings WHERE guild_id = ?`)
      .get(guildId) as GuildSettingsRow | undefined;

    if (row) {
      return mapRow(row);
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

    this.db
      .prepare(
        `INSERT INTO guild_settings (
          guild_id, language, default_backup_type, default_categories,
          message_limit_per_channel, max_auto_backups, notification_channel_id,
          allowed_role_ids, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(guild_id) DO UPDATE SET
          language = excluded.language,
          default_backup_type = excluded.default_backup_type,
          default_categories = excluded.default_categories,
          message_limit_per_channel = excluded.message_limit_per_channel,
          max_auto_backups = excluded.max_auto_backups,
          notification_channel_id = excluded.notification_channel_id,
          allowed_role_ids = excluded.allowed_role_ids,
          updated_at = excluded.updated_at`,
      )
      .run(
        updated.guildId,
        updated.language,
        updated.defaultBackupType,
        JSON.stringify(updated.defaultCategories),
        updated.messageLimitPerChannel,
        updated.maxAutoBackups,
        updated.notificationChannelId,
        JSON.stringify(updated.allowedRoleIds),
        updated.updatedAt,
      );

    return updated;
  }
}
