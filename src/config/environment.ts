import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';
import {
  DEFAULT_MAX_ASSET_SIZE_BYTES,
  DEFAULT_MAX_UNCOMPRESSED_SIZE_BYTES,
  DEFAULT_MAX_ZIP_ENTRIES,
  DEFAULT_MAX_ZIP_SIZE_BYTES,
  DEFAULT_MESSAGE_LIMIT,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from './constants.js';

dotenv.config({ quiet: true });

const envSchema = z.object({
  DISCORD_TOKEN: z.string().default(''),
  CLIENT_ID: z.string().default(''),
  GUILD_ID: z.string().optional(),
  DEFAULT_LANGUAGE: z.enum(SUPPORTED_LANGUAGES).default('tr'),
  DATABASE_PATH: z.string().default('./storage/database.json'),
  BACKUP_PATH: z.string().default('./storage/backups'),
  EXPORT_PATH: z.string().default('./storage/exports'),
  TEMP_PATH: z.string().default('./storage/temp'),
  LOG_PATH: z.string().default('./storage/logs'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  MAX_MESSAGE_LIMIT: z.coerce.number().int().min(1).max(5000).default(DEFAULT_MESSAGE_LIMIT),
  MAX_ZIP_SIZE_MB: z.coerce.number().min(1).max(1024).default(100),
  MAX_UNCOMPRESSED_SIZE_MB: z.coerce.number().min(1).max(2048).default(250),
  MAX_ZIP_ENTRIES: z.coerce.number().int().min(10).max(50000).default(DEFAULT_MAX_ZIP_ENTRIES),
  MAX_ASSET_SIZE_MB: z.coerce.number().min(1).max(50).default(10),
  OWNER_IDS: z.string().default(''),
});

export interface AppConfig {
  discordToken: string;
  clientId: string;
  guildId?: string;
  defaultLanguage: SupportedLanguage;
  databasePath: string;
  backupPath: string;
  exportPath: string;
  tempPath: string;
  logPath: string;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  maxMessageLimit: number;
  maxZipSizeBytes: number;
  maxUncompressedSizeBytes: number;
  maxZipEntries: number;
  maxAssetSizeBytes: number;
  ownerIds: string[];
}

export function loadConfig(overrides?: Partial<NodeJS.ProcessEnv>): AppConfig {
  const raw = envSchema.parse({ ...process.env, ...overrides });

  const ownerIds = raw.OWNER_IDS.split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  return {
    discordToken: raw.DISCORD_TOKEN.trim(),
    clientId: raw.CLIENT_ID.trim(),
    guildId: raw.GUILD_ID?.trim() || undefined,
    defaultLanguage: raw.DEFAULT_LANGUAGE,
    databasePath: path.resolve(raw.DATABASE_PATH),
    backupPath: path.resolve(raw.BACKUP_PATH),
    exportPath: path.resolve(raw.EXPORT_PATH),
    tempPath: path.resolve(raw.TEMP_PATH),
    logPath: path.resolve(raw.LOG_PATH),
    logLevel: raw.LOG_LEVEL,
    maxMessageLimit: raw.MAX_MESSAGE_LIMIT,
    maxZipSizeBytes: raw.MAX_ZIP_SIZE_MB
      ? Math.round(raw.MAX_ZIP_SIZE_MB * 1024 * 1024)
      : DEFAULT_MAX_ZIP_SIZE_BYTES,
    maxUncompressedSizeBytes: raw.MAX_UNCOMPRESSED_SIZE_MB
      ? Math.round(raw.MAX_UNCOMPRESSED_SIZE_MB * 1024 * 1024)
      : DEFAULT_MAX_UNCOMPRESSED_SIZE_BYTES,
    maxZipEntries: raw.MAX_ZIP_ENTRIES,
    maxAssetSizeBytes: raw.MAX_ASSET_SIZE_MB
      ? Math.round(raw.MAX_ASSET_SIZE_MB * 1024 * 1024)
      : DEFAULT_MAX_ASSET_SIZE_BYTES,
    ownerIds,
  };
}
