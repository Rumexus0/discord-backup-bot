import { JsonStorage } from '../../storage/JsonStorage.js';
import type { ThreadBackupData, ThreadsIndexData } from '../../types/backup.js';
import { withRetry } from '../../utils/helpers.js';
import type { BackupCategoryHandler, BackupContext } from './types.js';

export class ThreadsBackupHandler implements BackupCategoryHandler {
  public readonly category = 'threads' as const;
  public readonly order = 80;

  public async execute(ctx: BackupContext) {
    const threads: ThreadBackupData[] = [];
    const warnings: string[] = [];
    const filesWritten: string[] = [];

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
        messageCount: thread.messageCount ?? 0,
        messagesFile: null,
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
