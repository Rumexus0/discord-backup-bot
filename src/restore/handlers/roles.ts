import { JsonStorage } from '../../storage/JsonStorage.js';
import { rolesFileSchema } from '../../utils/schemas.js';
import { withRetry } from '../../utils/helpers.js';
import { createEmptyReportCounts, type RestoreCategoryHandler, type RestoreContext } from './types.js';

export class RolesRestoreHandler implements RestoreCategoryHandler {
  public readonly category = 'roles' as const;
  public readonly order = 20;

  public async execute(ctx: RestoreContext) {
    const report = createEmptyReportCounts();
    const roles = await JsonStorage.readJson(ctx.backupDir, 'roles.json', rolesFileSchema);
    const existingRoles = await withRetry(() => ctx.guild.roles.fetch());
    const botHighest = ctx.guild.members.me?.roles.highest.position ?? Number.MAX_SAFE_INTEGER;

    // Optional destructive cleanup in full mode
    if (ctx.mode === 'full' && ctx.allowDestructiveDelete) {
      const backupNames = new Set(roles.map((r) => r.name));
      for (const existing of existingRoles.values()) {
        if (existing.id === ctx.guild.id || existing.managed) continue;
        if (existing.position >= botHighest) continue;
        if (!backupNames.has(existing.name)) {
          try {
            await withRetry(() => existing.delete('Full restore cleanup'));
          } catch (err) {
            report.warnings.push(
              `Could not delete extra role "${existing.name}": ${err instanceof Error ? err.message : String(err)}`,
            );
          }
        }
      }
    }

    const ordered = [...roles].sort((a, b) => a.rawPosition - b.rawPosition);
    const positionsToSet: Array<{ role: string; position: number }> = [];

    for (const roleData of ordered) {
      report.attempted += 1;

      if (roleData.isEveryone) {
        ctx.idMaps.roles.set(roleData.id, ctx.guild.id);
        try {
          await withRetry(() =>
            ctx.guild.roles.everyone.setPermissions(BigInt(roleData.permissions)),
          );
          report.succeeded += 1;
        } catch (err) {
          report.failed += 1;
          report.errors.push(
            `Failed to update @everyone permissions: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
        continue;
      }

      if (roleData.managed) {
        report.skipped += 1;
        report.warnings.push(`Skipped managed role "${roleData.name}"`);
        continue;
      }

      const existing = existingRoles.find(
        (r) => !r.managed && r.id !== ctx.guild.id && r.name === roleData.name,
      );

      if (existing) {
        ctx.idMaps.roles.set(roleData.id, existing.id);
        if (existing.position >= botHighest) {
          report.skipped += 1;
          report.warnings.push(
            `Skipped role "${roleData.name}": positioned at or above bot's highest role`,
          );
          continue;
        }

        try {
          await withRetry(() =>
            existing.edit({
              color: roleData.color,
              hoist: roleData.hoist,
              mentionable: roleData.mentionable,
              permissions: BigInt(roleData.permissions),
            }),
          );
          positionsToSet.push({ role: existing.id, position: roleData.position });
          report.succeeded += 1;
        } catch (err) {
          report.failed += 1;
          report.errors.push(
            `Failed to update role "${roleData.name}": ${err instanceof Error ? err.message : String(err)}`,
          );
        }
        continue;
      }

      try {
        const created = await withRetry(() =>
          ctx.guild.roles.create({
            name: roleData.name,
            color: roleData.color,
            hoist: roleData.hoist,
            mentionable: roleData.mentionable,
            permissions: BigInt(roleData.permissions),
            reason: 'Backup restore',
          }),
        );
        ctx.idMaps.roles.set(roleData.id, created.id);
        positionsToSet.push({ role: created.id, position: roleData.position });
        report.succeeded += 1;
      } catch (err) {
        report.failed += 1;
        ctx.retryableFailures.push(`role:${roleData.name}`);
        report.errors.push(
          `Failed to create role "${roleData.name}": ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    if (positionsToSet.length > 0 && typeof ctx.guild.roles.setPositions === 'function') {
      try {
        const safePositions = positionsToSet.filter((p) => p.position < botHighest);
        if (safePositions.length > 0) {
          await withRetry(() => ctx.guild.roles.setPositions(safePositions));
        }
      } catch (err) {
        report.warnings.push(
          `Could not fully restore role positions: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    return report;
  }
}
