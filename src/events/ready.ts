import type { Client } from 'discord.js';
import type { BackupScheduler } from '../core/BackupScheduler.js';
import type { DatabaseClient } from '../database/client.js';
import type { LoggingService } from '../services/LoggingService.js';

export function registerReadyEvent(
  client: Client,
  deps: {
    logger: LoggingService;
    db: DatabaseClient;
    scheduler: BackupScheduler;
  },
): void {
  client.once('ready', (readyClient) => {
    const recovered = deps.db.recoverStaleJobs();
    if (recovered > 0) {
      deps.logger.warn(`Recovered ${recovered} stale in-progress jobs from previous run`);
    }

    deps.logger.info('Discord Backup Bot is ready', {
      tag: readyClient.user.tag,
      guildCount: readyClient.guilds.cache.size,
    });

    deps.scheduler.start();
  });
}
