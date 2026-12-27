import type { Guild } from 'discord.js';
import type { BackupCategory, RestoreMode, SupportedLanguage } from '../../config/constants.js';
import type { RestoreCategoryReport } from '../../types/restore.js';

export interface RestoreContext {
  guild: Guild;
  backupDir: string;
  mode: RestoreMode;
  language: SupportedLanguage;
  allowDestructiveDelete: boolean;
  restoreMessages: boolean;
  maxMessagesPerChannel: number;
  idMaps: {
    roles: Map<string, string>;
    channels: Map<string, string>;
    threads: Map<string, string>;
  };
  createdChannelIds: Set<string>;
  channelsHandlerRan: boolean;
  retryableFailures: string[];
}

export interface RestoreCategoryHandler {
  readonly category: BackupCategory;
  readonly order: number;
  execute(ctx: RestoreContext): Promise<Omit<RestoreCategoryReport, 'category' | 'durationMs'>>;
}

export function createEmptyReportCounts() {
  return {
    attempted: 0,
    succeeded: 0,
    skipped: 0,
    failed: 0,
    warnings: [] as string[],
    errors: [] as string[],
  };
}
