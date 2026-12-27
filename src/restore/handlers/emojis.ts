import fsp from 'node:fs/promises';
import { FileManager } from '../../storage/FileManager.js';
import { JsonStorage } from '../../storage/JsonStorage.js';
import { emojisFileSchema } from '../../utils/schemas.js';
import { withRetry } from '../../utils/helpers.js';
import { createEmptyReportCounts, type RestoreCategoryHandler, type RestoreContext } from './types.js';

export class EmojisRestoreHandler implements RestoreCategoryHandler {
  public readonly category = 'emojis' as const;
  public readonly order = 50;

  public async execute(ctx: RestoreContext) {
    const report = createEmptyReportCounts();
    const emojis = await JsonStorage.readJson(ctx.backupDir, 'emojis.json', emojisFileSchema);
    const existing = await withRetry(() => ctx.guild.emojis.fetch());

    for (const emojiData of emojis) {
      report.attempted += 1;
      if (emojiData.managed) {
        report.skipped += 1;
        report.warnings.push(`Skipped managed emoji :${emojiData.name}:`);
        continue;
      }

      if (existing.find((e) => e.name === emojiData.name)) {
        report.skipped += 1;
        continue;
      }

      let attachment: Buffer | string = emojiData.url;
      if (emojiData.assetPath) {
        try {
          const abs = FileManager.resolveSafePath(ctx.backupDir, emojiData.assetPath);
          if (await FileManager.exists(abs)) {
            attachment = await fsp.readFile(abs);
          }
        } catch {
          // Fall back to URL if local asset missing
        }
      }

      try {
        await withRetry(() =>
          ctx.guild.emojis.create({
            attachment,
            name: emojiData.name,
            roles: emojiData.roles
              .map((rid) => ctx.idMaps.roles.get(rid) ?? rid)
              .filter(Boolean),
            reason: 'Backup restore',
          }),
        );
        report.succeeded += 1;
      } catch (err) {
        report.failed += 1;
        report.errors.push(
          `Failed to restore emoji :${emojiData.name}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    return report;
  }
}
