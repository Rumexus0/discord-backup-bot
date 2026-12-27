import type {
  BackupCategory,
  RestoreMode,
  SupportedLanguage,
} from '../config/constants.js';

export interface RestoreOptions {
  backupId: string;
  mode: RestoreMode;
  categories?: BackupCategory[];
  requestedBy: string;
  language: SupportedLanguage;
  allowDestructiveDelete?: boolean;
  restoreMessages?: boolean;
  maxMessagesPerChannel?: number;
}

export interface RestoreCategoryReport {
  category: BackupCategory;
  attempted: number;
  succeeded: number;
  skipped: number;
  failed: number;
  warnings: string[];
  errors: string[];
  durationMs: number;
}

export interface RestoreReport {
  backupId: string;
  guildId: string;
  mode: RestoreMode;
  categories: BackupCategory[];
  status: 'completed' | 'partial' | 'failed';
  startedAt: string;
  completedAt: string;
  durationMs: number;
  reports: RestoreCategoryReport[];
  apiLimitations: string[];
  retryableFailures: string[];
}

export interface RestoreDiffItem {
  key: string;
  name: string;
  status: 'added' | 'removed' | 'modified';
  details?: string[];
}

export interface BackupComparisonResult {
  leftBackupId: string;
  rightBackupId: string;
  server: RestoreDiffItem[];
  roles: RestoreDiffItem[];
  channels: RestoreDiffItem[];
  permissions: RestoreDiffItem[];
  emojis: RestoreDiffItem[];
  stickers: RestoreDiffItem[];
  summary: {
    added: number;
    removed: number;
    modified: number;
  };
}
