import type { BackupCategory } from '../../config/constants.js';
import { AssetsBackupHandler } from './assets.js';
import { ChannelsBackupHandler } from './channels.js';
import { EmojisBackupHandler } from './emojis.js';
import { MessagesBackupHandler } from './messages.js';
import { PermissionsBackupHandler } from './permissions.js';
import { RolesBackupHandler } from './roles.js';
import { ServerBackupHandler } from './server.js';
import { StickersBackupHandler } from './stickers.js';
import { ThreadsBackupHandler } from './threads.js';
import type { BackupCategoryHandler } from './types.js';

export class BackupCategoryRegistry {
  private readonly handlers = new Map<BackupCategory, BackupCategoryHandler>();

  public register(handler: BackupCategoryHandler): this {
    this.handlers.set(handler.category, handler);
    return this;
  }

  public get(category: BackupCategory): BackupCategoryHandler | undefined {
    return this.handlers.get(category);
  }

  public getOrdered(categories: readonly BackupCategory[]): BackupCategoryHandler[] {
    const selected: BackupCategoryHandler[] = [];
    for (const cat of categories) {
      const handler = this.handlers.get(cat);
      if (handler) {
        selected.push(handler);
      }
    }
    return selected.sort((a, b) => a.order - b.order);
  }

  public listCategories(): BackupCategory[] {
    return [...this.handlers.keys()];
  }
}

export function createDefaultBackupRegistry(): BackupCategoryRegistry {
  return new BackupCategoryRegistry()
    .register(new ServerBackupHandler())
    .register(new RolesBackupHandler())
    .register(new ChannelsBackupHandler())
    .register(new PermissionsBackupHandler())
    .register(new EmojisBackupHandler())
    .register(new StickersBackupHandler())
    .register(new MessagesBackupHandler())
    .register(new ThreadsBackupHandler())
    .register(new AssetsBackupHandler());
}
