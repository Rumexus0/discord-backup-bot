import { z } from 'zod';
import {
  BACKUP_CATEGORIES,
  BACKUP_STATUSES,
  BACKUP_TYPES,
  SUPPORTED_LANGUAGES,
} from '../config/constants.js';

export const backupCategorySchema = z.enum(BACKUP_CATEGORIES);
export const backupTypeSchema = z.enum(BACKUP_TYPES);
export const backupStatusSchema = z.enum(BACKUP_STATUSES);
export const languageSchema = z.enum(SUPPORTED_LANGUAGES);

export const serverBackupSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().nullable(),
  verificationLevel: z.number().int().min(0),
  defaultMessageNotifications: z.number().int().min(0),
  explicitContentFilter: z.number().int().min(0),
  afkChannelId: z.string().nullable(),
  afkTimeout: z.number().int().min(0),
  systemChannelId: z.string().nullable(),
  systemChannelFlags: z.string(),
  rulesChannelId: z.string().nullable(),
  publicUpdatesChannelId: z.string().nullable(),
  safetyAlertsChannelId: z.string().nullable(),
  preferredLocale: z.string(),
  nsfwLevel: z.number().int().min(0),
  mfaLevel: z.number().int().min(0),
  premiumTier: z.number().int().min(0),
  premiumProgressBarEnabled: z.boolean(),
  features: z.array(z.string()),
  iconHash: z.string().nullable(),
  bannerHash: z.string().nullable(),
  splashHash: z.string().nullable(),
  discoverySplashHash: z.string().nullable(),
  vanityURLCode: z.string().nullable(),
  ownerId: z.string(),
  memberCount: z.number().int().min(0),
  unrestorableFields: z.array(z.string()),
});

export const roleBackupSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  color: z.number().int().min(0),
  hoist: z.boolean(),
  position: z.number().int(),
  rawPosition: z.number().int(),
  permissions: z.string(),
  managed: z.boolean(),
  mentionable: z.boolean(),
  unicodeEmoji: z.string().nullable(),
  iconHash: z.string().nullable(),
  tags: z
    .object({
      botId: z.string().nullable().optional(),
      integrationId: z.string().nullable().optional(),
      premiumSubscriberRole: z.boolean().optional(),
      subscriptionListingId: z.string().nullable().optional(),
      availableForPurchase: z.boolean().optional(),
      guildConnections: z.boolean().optional(),
    })
    .nullable(),
  isEveryone: z.boolean(),
});

export const rolesFileSchema = z.array(roleBackupSchema);

export const channelBackupSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  type: z.number().int(),
  typeName: z.string(),
  parentId: z.string().nullable(),
  position: z.number().int(),
  rawPosition: z.number().int(),
  topic: z.string().nullable(),
  nsfw: z.boolean(),
  rateLimitPerUser: z.number().int().min(0),
  bitrate: z.number().int().nullable(),
  userLimit: z.number().int().nullable(),
  rtcRegion: z.string().nullable(),
  videoQualityMode: z.number().int().nullable(),
  defaultAutoArchiveDuration: z.number().int().nullable(),
  defaultThreadRateLimitPerUser: z.number().int().nullable(),
  defaultSortOrder: z.number().int().nullable(),
  defaultForumLayout: z.number().int().nullable(),
  defaultReactionEmoji: z
    .object({
      id: z.string().nullable(),
      name: z.string().nullable(),
    })
    .nullable(),
  availableTags: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      moderated: z.boolean(),
      emoji: z
        .object({
          id: z.string().nullable(),
          name: z.string().nullable(),
        })
        .nullable(),
    }),
  ),
  flags: z.string(),
});

export const channelsFileSchema = z.array(channelBackupSchema);

export const permissionOverwriteSchema = z.object({
  channelId: z.string().min(1),
  channelName: z.string(),
  targetId: z.string().min(1),
  targetType: z.enum(['role', 'member']),
  allow: z.string(),
  deny: z.string(),
});

export const permissionsFileSchema = z.array(permissionOverwriteSchema);

export const emojiBackupSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  animated: z.boolean(),
  available: z.boolean(),
  managed: z.boolean(),
  requiresColons: z.boolean(),
  roles: z.array(z.string()),
  url: z.string(),
  assetPath: z.string().nullable(),
});

export const emojisFileSchema = z.array(emojiBackupSchema);

export const stickerBackupSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  description: z.string().nullable(),
  tags: z.string().nullable(),
  format: z.number().int(),
  formatName: z.string(),
  available: z.boolean(),
  url: z.string(),
  assetPath: z.string().nullable(),
});

export const stickersFileSchema = z.array(stickerBackupSchema);

export const messageBackupSchema = z.object({
  id: z.string().min(1),
  channelId: z.string().min(1),
  threadId: z.string().nullable(),
  authorId: z.string().min(1),
  authorTag: z.string(),
  authorIsBot: z.boolean(),
  content: z.string(),
  createdTimestamp: z.number(),
  editedTimestamp: z.number().nullable(),
  pinned: z.boolean(),
  tts: z.boolean(),
  embeds: z.array(
    z.object({
      title: z.string().nullable(),
      description: z.string().nullable(),
      url: z.string().nullable(),
      color: z.number().nullable(),
      timestamp: z.string().nullable(),
      fields: z.array(
        z.object({
          name: z.string(),
          value: z.string(),
          inline: z.boolean(),
        }),
      ),
      footer: z
        .object({
          text: z.string(),
          iconUrl: z.string().nullable(),
        })
        .nullable(),
      author: z
        .object({
          name: z.string(),
          url: z.string().nullable(),
          iconUrl: z.string().nullable(),
        })
        .nullable(),
      imageUrl: z.string().nullable(),
      thumbnailUrl: z.string().nullable(),
    }),
  ),
  attachments: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      url: z.string(),
      contentType: z.string().nullable(),
      size: z.number(),
      spoiler: z.boolean(),
    }),
  ),
  stickers: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      format: z.number(),
    }),
  ),
  components: z.array(
    z.object({
      type: z.number(),
      componentCount: z.number(),
    }),
  ),
  reference: z
    .object({
      channelId: z.string(),
      guildId: z.string().nullable(),
      messageId: z.string().nullable(),
    })
    .nullable(),
});

export const messagesChunkSchema = z.array(messageBackupSchema);

export const messagesIndexSchema = z.object({
  totalMessages: z.number().int().min(0),
  channels: z.array(
    z.object({
      channelId: z.string(),
      channelName: z.string(),
      messageCount: z.number().int().min(0),
      chunkFiles: z.array(z.string()),
    }),
  ),
  options: z.object({
    limitPerChannel: z.number().int().min(1),
    afterTimestamp: z.number().nullable(),
    beforeTimestamp: z.number().nullable(),
    channelIds: z.array(z.string()).nullable(),
  }),
  warnings: z.array(z.string()),
});

export const threadsIndexSchema = z.object({
  threads: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string(),
      type: z.number().int(),
      parentId: z.string().nullable(),
      ownerId: z.string().nullable(),
      archived: z.boolean(),
      locked: z.boolean(),
      invitable: z.boolean().nullable(),
      autoArchiveDuration: z.number().int().nullable(),
      rateLimitPerUser: z.number().int().min(0),
      appliedTags: z.array(z.string()),
      messageCount: z.number().int().min(0),
      messagesFile: z.string().nullable(),
    }),
  ),
  warnings: z.array(z.string()),
});

export const assetsBackupSchema = z.object({
  entries: z.array(
    z.object({
      key: z.enum(['icon', 'banner', 'splash', 'discoverySplash', 'emoji', 'sticker']),
      sourceId: z.string(),
      name: z.string(),
      relativePath: z.string(),
      contentType: z.string().nullable(),
      sizeBytes: z.number().int().min(0),
      sha256: z.string().regex(/^[a-f0-9]{64}$/),
      originalUrl: z.string(),
    }),
  ),
  skipped: z.array(
    z.object({
      key: z.string(),
      sourceId: z.string(),
      reason: z.string(),
    }),
  ),
});

export const backupMetadataSchema = z.object({
  backupId: z.string().min(1),
  guildId: z.string().min(1),
  guildName: z.string(),
  name: z.string().min(1),
  type: backupTypeSchema,
  categories: z.array(backupCategorySchema).min(1),
  createdBy: z.string().min(1),
  createdAt: z.string().min(1),
  schemaVersion: z.string().min(1),
  appVersion: z.string().min(1),
  language: languageSchema,
  status: backupStatusSchema,
  durationMs: z.number().min(0),
  totalSizeBytes: z.number().int().min(0),
  warnings: z.array(
    z.object({
      category: backupCategorySchema,
      code: z.string(),
      message: z.string(),
    }),
  ),
  categoryResults: z.array(
    z.object({
      category: backupCategorySchema,
      success: z.boolean(),
      itemCount: z.number().int().min(0),
      durationMs: z.number().min(0),
      filesWritten: z.array(z.string()),
      warnings: z.array(z.string()),
      error: z.string().optional(),
    }),
  ),
  isAutomatic: z.boolean(),
  apiLimitations: z.array(z.string()),
});

export const backupManifestSchema = z.object({
  schemaVersion: z.string().min(1),
  appVersion: z.string().min(1),
  backupId: z.string().min(1),
  guildId: z.string().min(1),
  createdAt: z.string().min(1),
  totalFiles: z.number().int().min(0),
  totalSizeBytes: z.number().int().min(0),
  files: z.array(
    z.object({
      path: z.string().min(1),
      sizeBytes: z.number().int().min(0),
      sha256: z.string().regex(/^[a-f0-9]{64}$/),
    }),
  ),
  manifestChecksum: z.string().regex(/^[a-f0-9]{64}$/),
});
