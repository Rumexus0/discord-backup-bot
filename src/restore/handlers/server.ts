import { JsonStorage } from '../../storage/JsonStorage.js';
import { serverBackupSchema } from '../../utils/schemas.js';
import { withRetry } from '../../utils/helpers.js';
import { createEmptyReportCounts, type RestoreCategoryHandler, type RestoreContext } from './types.js';

export class ServerRestoreHandler implements RestoreCategoryHandler {
  public readonly category = 'server' as const;
  public readonly order = 10;

  public async execute(ctx: RestoreContext) {
    const report = createEmptyReportCounts();
    const data = await JsonStorage.readJson(ctx.backupDir, 'server.json', serverBackupSchema);

    report.attempted = 1;
    try {
      const editPayload: Record<string, unknown> = {
        name: data.name,
        verificationLevel: data.verificationLevel,
        defaultMessageNotifications: data.defaultMessageNotifications,
        explicitContentFilter: data.explicitContentFilter,
        afkTimeout: data.afkTimeout,
        preferredLocale: data.preferredLocale,
        premiumProgressBarEnabled: data.premiumProgressBarEnabled,
      };
      if (data.description !== null) {
        editPayload.description = data.description;
      }

      await withRetry(() => ctx.guild.edit(editPayload));
      report.succeeded = 1;

      if (data.unrestorableFields.length > 0) {
        report.warnings.push(
          `Fields not restorable via Discord API: ${data.unrestorableFields.join(', ')}`,
        );
      }
    } catch (err) {
      report.failed = 1;
      const msg = err instanceof Error ? err.message : String(err);
      report.errors.push(`Failed to update server settings: ${msg}`);
    }

    return report;
  }
}
