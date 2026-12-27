import { OverwriteType, PermissionsBitField, type OverwriteResolvable } from 'discord.js';
import { JsonStorage } from '../../storage/JsonStorage.js';
import { permissionsFileSchema } from '../../utils/schemas.js';
import { withRetry } from '../../utils/helpers.js';
import { createEmptyReportCounts, type RestoreCategoryHandler, type RestoreContext } from './types.js';

export class PermissionsRestoreHandler implements RestoreCategoryHandler {
  public readonly category = 'permissions' as const;
  public readonly order = 40;

  public async execute(ctx: RestoreContext) {
    const report = createEmptyReportCounts();
    const overwrites = await JsonStorage.readJson(
      ctx.backupDir,
      'permissions.json',
      permissionsFileSchema,
    );

    const byChannel = new Map<string, typeof overwrites>();
    for (const ov of overwrites) {
      const list = byChannel.get(ov.channelId) ?? [];
      list.push(ov);
      byChannel.set(ov.channelId, list);
    }

    const guildChannels = await withRetry(() => ctx.guild.channels.fetch());

    for (const [oldChannelId, items] of byChannel.entries()) {
      const mappedChannelId = ctx.idMaps.channels.get(oldChannelId) ?? oldChannelId;
      const targetChannel =
        guildChannels.get(mappedChannelId) ??
        guildChannels.find((c) => c && c.name === items[0]?.channelName);

      if (!targetChannel || targetChannel.isThread() || !('permissionOverwrites' in targetChannel)) {
        report.skipped += items.length;
        report.warnings.push(`Skipped ${items.length} overwrites: target channel not found`);
        continue;
      }

      const payload: OverwriteResolvable[] = [];
      for (const ov of items) {
        report.attempted += 1;
        const targetId =
          ov.targetType === 'role'
            ? (ctx.idMaps.roles.get(ov.targetId) ?? ov.targetId)
            : ov.targetId;

        payload.push({
          id: targetId,
          type: ov.targetType === 'role' ? OverwriteType.Role : OverwriteType.Member,
          allow: new PermissionsBitField(BigInt(ov.allow)),
          deny: new PermissionsBitField(BigInt(ov.deny)),
        });
      }

      try {
        await withRetry(() => targetChannel.permissionOverwrites.set(payload));
        report.succeeded += payload.length;
      } catch (err) {
        report.failed += payload.length;
        report.errors.push(
          `Failed to apply permissions on #${targetChannel.name}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    return report;
  }
}
