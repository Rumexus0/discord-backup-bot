import { JsonStorage } from '../../storage/JsonStorage.js';
import type { EmojiBackupData } from '../../types/backup.js';
import { sanitizeFileName, withRetry } from '../../utils/helpers.js';
import type { BackupCategoryHandler, BackupContext } from './types.js';

export class EmojisBackupHandler implements BackupCategoryHandler {
  public readonly category = 'emojis' as const;
  public readonly order = 50;

  public async execute(ctx: BackupContext) {
    const fetched = await withRetry(() => ctx.guild.emojis.fetch());
    const emojis: EmojiBackupData[] = [];

    for (const emoji of fetched.values()) {
      if (!emoji) continue;
      const ext = emoji.animated ? 'gif' : 'png';
      const safeName = sanitizeFileName(emoji.name ?? emoji.id);
      emojis.push({
        id: emoji.id,
        name: emoji.name ?? emoji.id,
        animated: Boolean(emoji.animated),
        available: emoji.available ?? true,
        managed: Boolean(emoji.managed),
        requiresColons: emoji.requiresColons ?? true,
        roles: [...emoji.roles.cache.keys()],
        url: emoji.imageURL({ extension: ext }),
        assetPath: `assets/emojis/${emoji.id}_${safeName}.${ext}`,
      });
    }

    await JsonStorage.writeJson(ctx.stagingDir, 'emojis.json', emojis);

    return {
      success: true,
      itemCount: emojis.length,
      filesWritten: ['emojis.json'],
      warnings: [],
    };
  }
}
