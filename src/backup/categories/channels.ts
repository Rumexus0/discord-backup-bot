import { ChannelType, type NonThreadGuildBasedChannel } from 'discord.js';
import { JsonStorage } from '../../storage/JsonStorage.js';
import type { ChannelBackupData } from '../../types/backup.js';
import { withRetry } from '../../utils/helpers.js';
import type { BackupCategoryHandler, BackupContext } from './types.js';

function getChannelTypeName(type: ChannelType): string {
  return ChannelType[type] ?? String(type);
}

export class ChannelsBackupHandler implements BackupCategoryHandler {
  public readonly category = 'channels' as const;
  public readonly order = 30;

  public async execute(ctx: BackupContext) {
    const fetched = await withRetry(() => ctx.guild.channels.fetch());
    const channels: ChannelBackupData[] = [];

    for (const ch of fetched.values()) {
      if (!ch || ch.isThread()) continue;
      const guildChannel = ch as NonThreadGuildBasedChannel & {
        topic?: string | null;
        nsfw?: boolean;
        rateLimitPerUser?: number;
        bitrate?: number;
        userLimit?: number;
        rtcRegion?: string | null;
        videoQualityMode?: number | null;
        defaultAutoArchiveDuration?: number | null;
        defaultThreadRateLimitPerUser?: number | null;
        defaultSortOrder?: number | null;
        defaultForumLayout?: number | null;
        defaultReactionEmoji?: { id: string | null; name: string | null } | null;
        availableTags?: Array<{
          id: string;
          name: string;
          moderated: boolean;
          emoji?: { id: string | null; name: string | null } | null;
        }>;
      };

      channels.push({
        id: guildChannel.id,
        name: guildChannel.name,
        type: guildChannel.type,
        typeName: getChannelTypeName(guildChannel.type),
        parentId: guildChannel.parentId ?? null,
        position: guildChannel.position,
        rawPosition: guildChannel.rawPosition,
        topic: guildChannel.topic ?? null,
        nsfw: Boolean(guildChannel.nsfw),
        rateLimitPerUser: guildChannel.rateLimitPerUser ?? 0,
        bitrate: typeof guildChannel.bitrate === 'number' ? guildChannel.bitrate : null,
        userLimit: typeof guildChannel.userLimit === 'number' ? guildChannel.userLimit : null,
        rtcRegion: guildChannel.rtcRegion ?? null,
        videoQualityMode:
          typeof guildChannel.videoQualityMode === 'number'
            ? guildChannel.videoQualityMode
            : null,
        defaultAutoArchiveDuration:
          typeof guildChannel.defaultAutoArchiveDuration === 'number'
            ? guildChannel.defaultAutoArchiveDuration
            : null,
        defaultThreadRateLimitPerUser:
          typeof guildChannel.defaultThreadRateLimitPerUser === 'number'
            ? guildChannel.defaultThreadRateLimitPerUser
            : null,
        defaultSortOrder:
          typeof guildChannel.defaultSortOrder === 'number'
            ? guildChannel.defaultSortOrder
            : null,
        defaultForumLayout:
          typeof guildChannel.defaultForumLayout === 'number'
            ? guildChannel.defaultForumLayout
            : null,
        defaultReactionEmoji: guildChannel.defaultReactionEmoji
          ? {
              id: guildChannel.defaultReactionEmoji.id ?? null,
              name: guildChannel.defaultReactionEmoji.name ?? null,
            }
          : null,
        availableTags: Array.isArray(guildChannel.availableTags)
          ? guildChannel.availableTags.map((tag) => ({
              id: tag.id,
              name: tag.name,
              moderated: tag.moderated,
              emoji: tag.emoji
                ? { id: tag.emoji.id ?? null, name: tag.emoji.name ?? null }
                : null,
            }))
          : [],
        flags: guildChannel.flags?.bitfield?.toString() ?? '0',
      });
    }

    // Sort categories first, then by position
    channels.sort((a, b) => {
      const aCat = a.type === ChannelType.GuildCategory ? 0 : 1;
      const bCat = b.type === ChannelType.GuildCategory ? 0 : 1;
      if (aCat !== bCat) return aCat - bCat;
      return a.rawPosition - b.rawPosition;
    });

    await JsonStorage.writeJson(ctx.stagingDir, 'channels.json', channels);

    return {
      success: true,
      itemCount: channels.length,
      filesWritten: ['channels.json'],
      warnings: [],
    };
  }
}
