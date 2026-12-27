import type {
  BackupCategory,
  BackupStatus,
  BackupType,
  SupportedLanguage,
} from '../config/constants.js';

export interface ServerBackupData {
  id: string;
  name: string;
  description: string | null;
  verificationLevel: number;
  defaultMessageNotifications: number;
  explicitContentFilter: number;
  afkChannelId: string | null;
  afkTimeout: number;
  systemChannelId: string | null;
  systemChannelFlags: string;
  rulesChannelId: string | null;
  publicUpdatesChannelId: string | null;
  safetyAlertsChannelId: string | null;
  preferredLocale: string;
  nsfwLevel: number;
  mfaLevel: number;
  premiumTier: number;
  premiumProgressBarEnabled: boolean;
  features: string[];
  iconHash: string | null;
  bannerHash: string | null;
  splashHash: string | null;
  discoverySplashHash: string | null;
  vanityURLCode: string | null;
  ownerId: string;
  memberCount: number;
  unrestorableFields: string[];
}

export interface RoleBackupData {
  id: string;
  name: string;
  color: number;
  hoist: boolean;
  position: number;
  rawPosition: number;
  permissions: string;
  managed: boolean;
  mentionable: boolean;
  unicodeEmoji: string | null;
  iconHash: string | null;
  tags: {
    botId?: string | null;
    integrationId?: string | null;
    premiumSubscriberRole?: boolean;
    subscriptionListingId?: string | null;
    availableForPurchase?: boolean;
    guildConnections?: boolean;
  } | null;
  isEveryone: boolean;
}

export interface ChannelBackupData {
  id: string;
  name: string;
  type: number;
  typeName: string;
  parentId: string | null;
  position: number;
  rawPosition: number;
  topic: string | null;
  nsfw: boolean;
  rateLimitPerUser: number;
  bitrate: number | null;
  userLimit: number | null;
  rtcRegion: string | null;
  videoQualityMode: number | null;
  defaultAutoArchiveDuration: number | null;
  defaultThreadRateLimitPerUser: number | null;
  defaultSortOrder: number | null;
  defaultForumLayout: number | null;
  defaultReactionEmoji: {
    id: string | null;
    name: string | null;
  } | null;
  availableTags: Array<{
    id: string;
    name: string;
    moderated: boolean;
    emoji: {
      id: string | null;
      name: string | null;
    } | null;
  }>;
  flags: string;
}

export interface PermissionOverwriteData {
  channelId: string;
  channelName: string;
  targetId: string;
  targetType: 'role' | 'member';
  allow: string;
  deny: string;
}

export interface EmojiBackupData {
  id: string;
  name: string;
  animated: boolean;
  available: boolean;
  managed: boolean;
  requiresColons: boolean;
  roles: string[];
  url: string;
  assetPath: string | null;
}

export interface StickerBackupData {
  id: string;
  name: string;
  description: string | null;
  tags: string | null;
  format: number;
  formatName: string;
  available: boolean;
  url: string;
  assetPath: string | null;
}

export interface MessageAttachmentData {
  id: string;
  name: string;
  url: string;
  contentType: string | null;
  size: number;
  spoiler: boolean;
}

export interface MessageEmbedData {
  title: string | null;
  description: string | null;
  url: string | null;
  color: number | null;
  timestamp: string | null;
  fields: Array<{
    name: string;
    value: string;
    inline: boolean;
  }>;
  footer: {
    text: string;
    iconUrl: string | null;
  } | null;
  author: {
    name: string;
    url: string | null;
    iconUrl: string | null;
  } | null;
  imageUrl: string | null;
  thumbnailUrl: string | null;
}

export interface MessageComponentSummary {
  type: number;
  componentCount: number;
}

export interface MessageBackupData {
  id: string;
  channelId: string;
  threadId: string | null;
  authorId: string;
  authorTag: string;
  authorIsBot: boolean;
  content: string;
  createdTimestamp: number;
  editedTimestamp: number | null;
  pinned: boolean;
  tts: boolean;
  embeds: MessageEmbedData[];
  attachments: MessageAttachmentData[];
  stickers: Array<{
    id: string;
    name: string;
    format: number;
  }>;
  components: MessageComponentSummary[];
  reference: {
    channelId: string;
    guildId: string | null;
    messageId: string | null;
  } | null;
}

export interface ThreadBackupData {
  id: string;
  name: string;
  type: number;
  parentId: string | null;
  ownerId: string | null;
  archived: boolean;
  locked: boolean;
  invitable: boolean | null;
  autoArchiveDuration: number | null;
  rateLimitPerUser: number;
  appliedTags: string[];
  messageCount: number;
  messagesFile: string | null;
}

export interface AssetBackupEntry {
  key: 'icon' | 'banner' | 'splash' | 'discoverySplash' | 'emoji' | 'sticker';
  sourceId: string;
  name: string;
  relativePath: string;
  contentType: string | null;
  sizeBytes: number;
  sha256: string;
  originalUrl: string;
}

export interface AssetsBackupData {
  entries: AssetBackupEntry[];
  skipped: Array<{
    key: string;
    sourceId: string;
    reason: string;
  }>;
}

export interface MessageChannelManifest {
  channelId: string;
  channelName: string;
  messageCount: number;
  chunkFiles: string[];
}

export interface MessagesIndexData {
  totalMessages: number;
  channels: MessageChannelManifest[];
  options: {
    limitPerChannel: number;
    afterTimestamp: number | null;
    beforeTimestamp: number | null;
    channelIds: string[] | null;
  };
  warnings: string[];
}

export interface ThreadsIndexData {
  threads: ThreadBackupData[];
  warnings: string[];
}

export interface BackupCategoryWarning {
  category: BackupCategory;
  code: string;
  message: string;
}

export interface BackupCategoryResult {
  category: BackupCategory;
  success: boolean;
  itemCount: number;
  durationMs: number;
  filesWritten: string[];
  warnings: string[];
  error?: string;
}

export interface BackupMetadata {
  backupId: string;
  guildId: string;
  guildName: string;
  name: string;
  type: BackupType;
  categories: BackupCategory[];
  createdBy: string;
  createdAt: string;
  schemaVersion: string;
  appVersion: string;
  language: SupportedLanguage;
  status: BackupStatus;
  durationMs: number;
  totalSizeBytes: number;
  warnings: BackupCategoryWarning[];
  categoryResults: BackupCategoryResult[];
  isAutomatic: boolean;
  apiLimitations: string[];
}

export interface ManifestFileEntry {
  path: string;
  sizeBytes: number;
  sha256: string;
}

export interface BackupManifest {
  schemaVersion: string;
  appVersion: string;
  backupId: string;
  guildId: string;
  createdAt: string;
  totalFiles: number;
  totalSizeBytes: number;
  files: ManifestFileEntry[];
  manifestChecksum: string;
}

export interface BackupOptions {
  name?: string;
  type: BackupType;
  categories?: BackupCategory[];
  createdBy: string;
  language: SupportedLanguage;
  isAutomatic?: boolean;
  messageOptions?: {
    limitPerChannel?: number;
    afterTimestamp?: number | null;
    beforeTimestamp?: number | null;
    channelIds?: string[] | null;
  };
}

export interface BackupSummaryResult {
  metadata: BackupMetadata;
  manifest: BackupManifest;
  directoryPath: string;
}
