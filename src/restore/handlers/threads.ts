import { ChannelType, type AnyThreadChannel } from 'discord.js';
import { JsonStorage } from '../../storage/JsonStorage.js';
import { threadsIndexSchema } from '../../utils/schemas.js';
import { withRetry } from '../../utils/helpers.js';
import { createEmptyReportCounts, type RestoreCategoryHandler, type RestoreContext } from './types.js';

export class ThreadsRestoreHandler implements RestoreCategoryHandler {
  public readonly category = 'threads' as const;
  public readonly order = 70;

  public async execute(ctx: RestoreContext) {
    const report = createEmptyReportCounts();
    const index = await JsonStorage.readJson(
      ctx.backupDir,
      'threads/index.json',
      threadsIndexSchema,
    );

    const guildChannels = await withRetry(() => ctx.guild.channels.fetch());

    for (const threadData of index.threads) {
      report.attempted += 1;
      const mappedParentId = threadData.parentId
        ? (ctx.idMaps.channels.get(threadData.parentId) ?? threadData.parentId)
        : null;

      const parentChannel = mappedParentId ? guildChannels.get(mappedParentId) : undefined;
      if (!parentChannel || !('threads' in parentChannel) || !parentChannel.threads) {
        report.skipped += 1;
        report.warnings.push(`Skipped thread "${threadData.name}": parent channel not found`);
        continue;
      }

      try {
        let created: AnyThreadChannel;
        if (
          parentChannel.type === ChannelType.GuildForum ||
          parentChannel.type === ChannelType.GuildMedia
        ) {
          created = await withRetry(async () =>
            parentChannel.threads.create({
              name: threadData.name,
              autoArchiveDuration: threadData.autoArchiveDuration ?? undefined,
              rateLimitPerUser: threadData.rateLimitPerUser,
              message: { content: `[Restored thread: ${threadData.name}]` },
              reason: 'Backup restore',
            }),
          );
        } else {
          created = await withRetry(async () =>
            parentChannel.threads.create({
              name: threadData.name,
              autoArchiveDuration: threadData.autoArchiveDuration ?? undefined,
              rateLimitPerUser: threadData.rateLimitPerUser,
              reason: 'Backup restore',
            }),
          );
        }
        ctx.idMaps.threads.set(threadData.id, created.id);
        if (threadData.locked) {
          await withRetry(async () => {
            await created.setLocked(true);
          }).catch(() => undefined);
        }
        if (threadData.archived) {
          await withRetry(async () => {
            await created.setArchived(true);
          }).catch(() => undefined);
        }
        report.succeeded += 1;
      } catch (err) {
        report.failed += 1;
        report.errors.push(
          `Failed to restore thread "${threadData.name}": ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    return report;
  }
}
