export const APP_VERSION = '1.0.0';
export const BACKUP_SCHEMA_VERSION = '1.0.0';

export const SUPPORTED_LANGUAGES = ['tr', 'en'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const BACKUP_TYPES = ['full', 'structure', 'custom'] as const;
export type BackupType = (typeof BACKUP_TYPES)[number];

export const BACKUP_STATUSES = [
  'pending',
  'in_progress',
  'completed',
  'partial',
  'failed',
  'deleted',
] as const;
export type BackupStatus = (typeof BACKUP_STATUSES)[number];

export const RESTORE_MODES = ['merge', 'full', 'selective'] as const;
export type RestoreMode = (typeof RESTORE_MODES)[number];

export const BACKUP_CATEGORIES = [
  'server',
  'roles',
  'channels',
  'permissions',
  'emojis',
  'stickers',
  'messages',
  'threads',
  'assets',
] as const;
export type BackupCategory = (typeof BACKUP_CATEGORIES)[number];

export const STRUCTURE_CATEGORIES: readonly BackupCategory[] = [
  'server',
  'roles',
  'channels',
  'permissions',
  'emojis',
  'stickers',
  'assets',
];

export const FULL_CATEGORIES: readonly BackupCategory[] = [...BACKUP_CATEGORIES];

export const SCHEDULE_FREQUENCIES = ['hourly', 'daily', 'weekly', 'custom'] as const;
export type ScheduleFrequency = (typeof SCHEDULE_FREQUENCIES)[number];

export const DEFAULT_MESSAGE_LIMIT = 100;
export const MAX_HARD_MESSAGE_LIMIT = 5000;
export const MESSAGE_FETCH_BATCH_SIZE = 100;
export const MESSAGE_CHUNK_SIZE = 200;
export const DEFAULT_MAX_ZIP_SIZE_BYTES = 100 * 1024 * 1024;
export const DEFAULT_MAX_UNCOMPRESSED_SIZE_BYTES = 250 * 1024 * 1024;
export const DEFAULT_MAX_ZIP_ENTRIES = 5000;
export const DEFAULT_MAX_ASSET_SIZE_BYTES = 10 * 1024 * 1024;
export const DEFAULT_MAX_AUTO_BACKUPS = 5;
export const DISCORD_API_RETRY_MAX = 3;
export const DISCORD_API_BASE_DELAY_MS = 1000;
export const CONFIRMATION_TIMEOUT_MS = 60_000;
export const SCHEDULER_TICK_INTERVAL_MS = 30_000;

export const ALLOWED_ASSET_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.json',
]);

export const SAFE_ID_REGEX = /^[A-Za-z0-9_-]{1,64}$/;
export const SNOWFLAKE_REGEX = /^\d{17,20}$/;

export const EMBED_COLORS = {
  PRIMARY: 0x3b82f6,
  SUCCESS: 0x22c55e,
  WARNING: 0xf59e0b,
  ERROR: 0xef4444,
  INFO: 0x06b6d4,
  NEUTRAL: 0x64748b,
} as const;
