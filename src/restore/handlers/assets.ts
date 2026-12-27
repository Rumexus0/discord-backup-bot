import fsp from 'node:fs/promises';
import { FileManager } from '../../storage/FileManager.js';
import { JsonStorage } from '../../storage/JsonStorage.js';
import { assetsBackupSchema } from '../../utils/schemas.js';
import { withRetry } from '../../utils/helpers.js';
import { createEmptyReportCounts, type RestoreCategoryHandler, type RestoreContext } from './types.js';

export class AssetsRestoreHandler implements RestoreCategoryHandler {
  public readonly category = 'assets' as const;
  public readonly order = 90;

  public async execute(ctx: RestoreContext) {
    const report = createEmptyReportCounts();
    const assets = await JsonStorage.readJson(
      ctx.backupDir,
      'assets/index.json',
      assetsBackupSchema,
    );

    const serverAssets = assets.entries.filter(
      (a) =>
        a.key === 'icon' ||
        a.key === 'banner' ||
        a.key === 'splash' ||
        a.key === 'discoverySplash',
    );

    for (const asset of serverAssets) {
      report.attempted += 1;
      try {
        const abs = FileManager.resolveSafePath(ctx.backupDir, asset.relativePath);
        if (!(await FileManager.exists(abs))) {
          report.skipped += 1;
          report.warnings.push(`Asset file missing: ${asset.relativePath}`);
          continue;
        }
        const buffer = await fsp.readFile(abs);
        if (asset.key === 'icon') {
          await withRetry(() => ctx.guild.setIcon(buffer, 'Backup restore'));
        } else if (asset.key === 'banner') {
          await withRetry(() => ctx.guild.setBanner(buffer, 'Backup restore'));
        } else if (asset.key === 'splash') {
          await withRetry(() => ctx.guild.setSplash(buffer, 'Backup restore'));
        } else if (asset.key === 'discoverySplash') {
          await withRetry(() => ctx.guild.setDiscoverySplash(buffer, 'Backup restore'));
        }
        report.succeeded += 1;
      } catch (err) {
        report.failed += 1;
        report.errors.push(
          `Failed to restore server ${asset.key}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    return report;
  }
}
