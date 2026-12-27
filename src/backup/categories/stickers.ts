import { StickerFormatType } from 'discord.js';
import { JsonStorage } from '../../storage/JsonStorage.js';
import type { StickerBackupData } from '../../types/backup.js';
import { sanitizeFileName, withRetry } from '../../utils/helpers.js';
import type { BackupCategoryHandler, BackupContext } from './types.js';

function stickerExtension(format: StickerFormatType): string {
  switch (format) {
    case StickerFormatType.Lottie:
      return 'json';
    case StickerFormatType.GIF:
      return 'gif';
    case StickerFormatType.APNG:
    case StickerFormatType.PNG:
    default:
      return 'png';
  }
}

export class StickersBackupHandler implements BackupCategoryHandler {
  public readonly category = 'stickers' as const;
  public readonly order = 60;

  public async execute(ctx: BackupContext) {
    const fetched = await withRetry(() => ctx.guild.stickers.fetch());
    const stickers: StickerBackupData[] = [];

    for (const sticker of fetched.values()) {
      if (!sticker) continue;
      const ext = stickerExtension(sticker.format);
      const safeName = sanitizeFileName(sticker.name);
      stickers.push({
        id: sticker.id,
        name: sticker.name,
        description: sticker.description ?? null,
        tags: sticker.tags ?? null,
        format: sticker.format,
        formatName: StickerFormatType[sticker.format] ?? String(sticker.format),
        available: sticker.available ?? true,
        url: sticker.url,
        assetPath: `assets/stickers/${sticker.id}_${safeName}.${ext}`,
      });
    }

    await JsonStorage.writeJson(ctx.stagingDir, 'stickers.json', stickers);

    return {
      success: true,
      itemCount: stickers.length,
      filesWritten: ['stickers.json'],
      warnings: [],
    };
  }
}
