import type { BackupCategory } from '../../config/constants.js';
import { AssetsRestoreHandler } from './assets.js';
import { ChannelsRestoreHandler } from './channels.js';
import { EmojisRestoreHandler } from './emojis.js';
import { MessagesRestoreHandler } from './messages.js';
import { PermissionsRestoreHandler } from './permissions.js';
import { RolesRestoreHandler } from './roles.js';
import { ServerRestoreHandler } from './server.js';
import { StickersRestoreHandler } from './stickers.js';
import { ThreadsRestoreHandler } from './threads.js';
import type { RestoreCategoryHandler } from './types.js';

export class RestoreHandlerRegistry {
  private readonly handlers = new Map<BackupCategory, RestoreCategoryHandler>();

  public register(handler: RestoreCategoryHandler): this {
    this.handlers.set(handler.category, handler);
    return this;
  }

  public getOrdered(categories: readonly BackupCategory[]): RestoreCategoryHandler[] {
    const selected: RestoreCategoryHandler[] = [];
    for (const cat of categories) {
      const handler = this.handlers.get(cat);
      if (handler) {
        selected.push(handler);
      }
    }
    return selected.sort((a, b) => a.order - b.order);
  }
}

export function createDefaultRestoreRegistry(): RestoreHandlerRegistry {
  return new RestoreHandlerRegistry()
    .register(new ServerRestoreHandler())
    .register(new RolesRestoreHandler())
    .register(new ChannelsRestoreHandler())
    .register(new PermissionsRestoreHandler())
    .register(new EmojisRestoreHandler())
    .register(new StickersRestoreHandler())
    .register(new ThreadsRestoreHandler())
    .register(new MessagesRestoreHandler())
    .register(new AssetsRestoreHandler());
}
