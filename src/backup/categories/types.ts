import type { Guild } from 'discord.js';
import type { BackupCategory, SupportedLanguage } from '../../config/constants.js';
import type { BackupCategoryResult } from '../../types/backup.js';

export interface BackupContext {
  guild: Guild;
  stagingDir: string;
  backupId: string;
  language: SupportedLanguage;
  maxAssetSizeBytes: number;
  messageOptions: {
    limitPerChannel: number;
    afterTimestamp: number | null;
    beforeTimestamp: number | null;
    channelIds: string[] | null;
  };
  shared: {
    fetchBuffer?: (url: string, maxBytes: number) => Promise<{ buffer: Buffer; contentType: string | null }>;
  };
}

export interface BackupCategoryHandler {
  readonly category: BackupCategory;
  readonly order: number;
  execute(ctx: BackupContext): Promise<Omit<BackupCategoryResult, 'category' | 'durationMs'>>;
}
