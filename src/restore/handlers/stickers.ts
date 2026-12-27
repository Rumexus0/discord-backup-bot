import fsp from 'node:fs/promises';
import { FileManager } from '../../storage/FileManager.js';
import { JsonStorage } from '../../storage/JsonStorage.js';
import { stickersFileSchema } from '../../utils/schemas.js';
import { withRetry } from '../../utils/helpers.js';
import { createEmptyReportCounts, type RestoreCategoryHandler, type RestoreContext } from './types.js';

export class StickersRestoreHandler implements RestoreCategoryHandler {
  public readonly category = 'stickers' as const;
  public readonly order = 60;

  public async execute(ctx: RestoreContext) {
    const report = createEmptyReportCounts();
    const stickers = await JsonStorage.readJson(ctx.backupDir, 'stickers.json', stickersFileSchema);
    const existing = await withRetry(() => ctx.guild.stickers.fetch());

    for (const stickerData of stickers) {
      report.attempted += 1;

      if (existing.find((s) => s.name === stickerData.name)) {
        report.skipped += 1;
        continue;
      }

      let file: Buffer | string = stickerData.url;
      if (stickerData.assetPath) {
        try {
          const abs = FileManager.resolveSafePath(ctx.backupDir, stickerData.assetPath);
          if (await FileManager.exists(abs)) {
            file = await fsp.readFile(abs);
          }
        } catch {
          // fallback to URL
        }
      }

      try {
        await withRetry(() =>
          ctx.guild.stickers.create({
            file,
            name: stickerData.name,
            tags: stickerData.tags ?? 'sticker',
            description: stickerData.description ?? undefined,
            reason: 'Backup restore',
          }),
        );
        report.succeeded += 1;
      } catch (err) {
        report.failed += 1;
        report.errors.push(
          `Failed to restore sticker "${stickerData.name}": ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    return report;
  }
}
