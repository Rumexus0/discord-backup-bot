import type {
  BackupCategory,
  BackupStatus,
  BackupType,
  ScheduleFrequency,
  SupportedLanguage,
} from '../config/constants.js';

export interface BackupRecord {
  id: string;
  guildId: string;
  name: string;
  type: BackupType;
  categories: BackupCategory[];
  status: BackupStatus;
  sizeBytes: number;
  directoryPath: string;
  manifestChecksum: string;
  createdBy: string;
  isAutomatic: boolean;
  durationMs: number;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GuildSettingsRecord {
  guildId: string;
  language: SupportedLanguage;
  defaultBackupType: BackupType;
  defaultCategories: BackupCategory[];
  messageLimitPerChannel: number;
  maxAutoBackups: number;
  notificationChannelId: string | null;
  allowedRoleIds: string[];
  updatedAt: string;
}

export interface ScheduleRecord {
  id: number;
  guildId: string;
  enabled: boolean;
  frequency: ScheduleFrequency;
  intervalMinutes: number;
  backupType: BackupType;
  categories: BackupCategory[];
  maxBackups: number;
  lastRunAt: string | null;
  nextRunAt: string | null;
  lastStatus: string | null;
  lastError: string | null;
  createdBy: string;
  updatedAt: string;
}

export interface AuditLogRecord {
  id: number;
  guildId: string;
  userId: string;
  action: string;
  targetId: string | null;
  status: 'success' | 'failure' | 'denied';
  details: string | null;
  createdAt: string;
}

export interface JobHistoryRecord {
  id: number;
  guildId: string;
  backupId: string | null;
  jobType: 'backup' | 'restore' | 'export' | 'import' | 'delete' | 'auto_backup';
  status: 'in_progress' | 'completed' | 'partial' | 'failed';
  startedBy: string;
  startedAt: string;
  completedAt: string | null;
  durationMs: number | null;
  details: string | null;
  errorMessage: string | null;
}
