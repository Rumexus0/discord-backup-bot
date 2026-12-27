import { ChannelType } from 'discord.js';
import { JsonStorage } from '../../storage/JsonStorage.js';
import { channelsFileSchema } from '../../utils/schemas.js';
import { withRetry } from '../../utils/helpers.js';
import { createEmptyReportCounts, type RestoreCategoryHandler, type RestoreContext } from './types.js';

export class ChannelsRestoreHandler implements RestoreCategoryHandler {
  public readonly category = 'channels' as const;
  public readonly order = 30;

  public async execute(ctx: RestoreContext) {
    const report = createEmptyReportCounts();
    ctx.channelsHandlerRan = true;
    const channels = await JsonStorage.readJson(ctx.backupDir, 'channels.json', channelsFileSchema);
    const existingChannels = await withRetry(() => ctx.guild.channels.fetch());

    if (ctx.mode === 'full' && ctx.allowDestructiveDelete) {
      const backupKeys = new Set(channels.map((c) => `${c.type}:${c.name}`));
      for (const existing of existingChannels.values()) {
        if (!existing || existing.isThread()) continue;
        if (!backupKeys.has(`${existing.type}:${existing.name}`)) {
          try {
            await withRetry(async () => {
              await existing.delete('Full restore cleanup');
            });
          } catch (err) {
            report.warnings.push(
              `Could not delete extra channel "${existing.name}": ${err instanceof Error ? err.message : String(err)}`,
            );
          }
        }
      }
    }

    const categories = channels
      .filter((c) => c.type === ChannelType.GuildCategory)
      .sort((a, b) => a.rawPosition - b.rawPosition);
    const others = channels
      .filter((c) => c.type !== ChannelType.GuildCategory)
      .sort((a, b) => a.rawPosition - b.rawPosition);

    // Phase 1: Categories
    for (const cat of categories) {
      report.attempted += 1;
      const existing = existingChannels.find(
        (c) => c && !c.isThread() && c.type === ChannelType.GuildCategory && c.name === cat.name,
      );
      if (existing) {
        ctx.idMaps.channels.set(cat.id, existing.id);
        report.skipped += 1;
        continue;
      }

      try {
        const created = await withRetry(() =>
          ctx.guild.channels.create({
            name: cat.name,
            type: ChannelType.GuildCategory,
            position: cat.position,
            reason: 'Backup restore',
          }),
        );
        ctx.idMaps.channels.set(cat.id, created.id);
        report.succeeded += 1;
      } catch (err) {
        report.failed += 1;
        ctx.retryableFailures.push(`category:${cat.name}`);
        report.errors.push(
          `Failed to create category "${cat.name}": ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    // Phase 2: Non-category channels
    for (const ch of others) {
      report.attempted += 1;
      const mappedParentId = ch.parentId ? (ctx.idMaps.channels.get(ch.parentId) ?? null) : null;
      const existing = existingChannels.find(
        (c) =>
          c &&
          !c.isThread() &&
          c.type === ch.type &&
          c.name === ch.name &&
          (c.parentId ?? null) === mappedParentId,
      );

      if (existing) {
        ctx.idMaps.channels.set(ch.id, existing.id);
        report.skipped += 1;
        continue;
      }

      try {
        const options: Record<string, unknown> = {
          name: ch.name,
          type: ch.type,
          parent: mappedParentId ?? undefined,
          position: ch.position,
          nsfw: ch.nsfw,
          rateLimitPerUser: ch.rateLimitPerUser,
          reason: 'Backup restore',
        };

        if (ch.topic !== null) {
          options.topic = ch.topic;
        }
        if (
          ch.type === ChannelType.GuildVoice ||
          ch.type === ChannelType.GuildStageVoice
        ) {
          if (ch.bitrate !== null) options.bitrate = ch.bitrate;
          if (ch.userLimit !== null) options.userLimit = ch.userLimit;
          if (ch.rtcRegion !== null) options.rtcRegion = ch.rtcRegion;
        }
        if (ch.defaultAutoArchiveDuration !== null) {
          options.defaultAutoArchiveDuration = ch.defaultAutoArchiveDuration;
        }

        const created = await withRetry(() =>
          ctx.guild.channels.create(
            options as unknown as Parameters<typeof ctx.guild.channels.create>[0],
          ),
        );
        ctx.idMaps.channels.set(ch.id, created.id);
        ctx.createdChannelIds.add(ch.id);
        report.succeeded += 1;
      } catch (err) {
        report.failed += 1;
        ctx.retryableFailures.push(`channel:${ch.name}`);
        report.errors.push(
          `Failed to create channel "${ch.name}": ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    return report;
  }
}
