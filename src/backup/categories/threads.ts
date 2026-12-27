import { PermissionsBitField } from 'discord.js';
import { JsonStorage } from '../../storage/JsonStorage.js';
import type { ThreadBackupData, ThreadsIndexData } from '../../types/backup.js';
import { withRetry } from '../../utils/helpers.js';
import { fetchBoundedMessages } from './messages.js';
import type { BackupCategoryHandler, BackupContext } from './types.js';

export class ThreadsBackupHandler implements BackupCategoryHandler {
  public readonly category = 'threads' as const;
  public readonly order = 80;

  public async execute(ctx: BackupContext) {
    const threads: ThreadBackupData[] = [];
    const warnings: string[] = [];
    const filesWritten: string[] = [];
    const me = ctx.guild.members.me;

    let activeThreads;
    try {
      activeThreads = await withRetry(() => ctx.guild.channels.fetchActiveThreads());
    } catch (err) {
      warnings.push(
        `Could not fetch active threads: ${err instanceof Error ? err.message : String(err)}`,
      );
      activeThreads = null;
    }

    const allThreads = activeThreads ? [...activeThreads.threads.values()] : [];

    for (const thread of allThreads) {
      let messagesFile: string | null = null;
      let messageCount = thread.messageCount ?? 0;

      const canRead =
        !me ||
        (thread.permissionsFor(me)?.has(PermissionsBitField.Flags.ViewChannel) &&
          thread.permissionsFor(me)?.has(PermissionsBitField.Flags.ReadMessageHistory));

      if (canRead) {
        try {
          const msgs = await fetchBoundedMessages(thread, {
            limit: Math.min(ctx.messageOptions.limitPerChannel, 200),
            afterTimestamp: ctx.messageOptions.afterTimestamp,
            beforeTimestamp: ctx.messageOptions.beforeTimestamp,
          });
          if (msgs.length > 0) {
            messagesFile = `threads/${thread.id}_messages.json`;
            const tagged = msgs.map((m) => ({ ...m, threadId: thread.id }));
            await JsonStorage.writeJson(ctx.stagingDir, messagesFile, tagged);
            filesWritten.push(messagesFile);
            messageCount = tagged.length;
          }
        } catch (err) {
          warnings.push(
            `Could not read messages for thread "${thread.name}": ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      } else {
        warnings.push(`Skipped thread messages for "${thread.name}": missing permissions`);
      }

      threads.push({
        id: thread.id,
        name: thread.name,
        type: thread.type,
        parentId: thread.parentId ?? null,
        ownerId: thread.ownerId ?? null,
        archived: Boolean(thread.archived),
        locked: Boolean(thread.locked),
        invitable: thread.invitable ?? null,
        autoArchiveDuration: thread.autoArchiveDuration ?? null,
        rateLimitPerUser: thread.rateLimitPerUser ?? 0,
        appliedTags: [...(thread.appliedTags ?? [])],
        messageCount,
        messagesFile,
      });
    }

    const index: ThreadsIndexData = { threads, warnings };
    await JsonStorage.writeJson(ctx.stagingDir, 'threads/index.json', index);
    filesWritten.push('threads/index.json');

    return {
      success: true,
      itemCount: threads.length,
      filesWritten,
      warnings,
    };
  }
}
