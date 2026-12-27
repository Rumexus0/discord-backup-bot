import { OverwriteType } from 'discord.js';
import { JsonStorage } from '../../storage/JsonStorage.js';
import type { PermissionOverwriteData } from '../../types/backup.js';
import { withRetry } from '../../utils/helpers.js';
import type { BackupCategoryHandler, BackupContext } from './types.js';

export class PermissionsBackupHandler implements BackupCategoryHandler {
  public readonly category = 'permissions' as const;
  public readonly order = 40;

  public async execute(ctx: BackupContext) {
    const fetched = await withRetry(() => ctx.guild.channels.fetch());
    const overwrites: PermissionOverwriteData[] = [];

    for (const ch of fetched.values()) {
      if (!ch || ch.isThread() || !('permissionOverwrites' in ch)) continue;

      for (const ov of ch.permissionOverwrites.cache.values()) {
        overwrites.push({
          channelId: ch.id,
          channelName: ch.name,
          targetId: ov.id,
          targetType: ov.type === OverwriteType.Role ? 'role' : 'member',
          allow: ov.allow.bitfield.toString(),
          deny: ov.deny.bitfield.toString(),
        });
      }
    }

    await JsonStorage.writeJson(ctx.stagingDir, 'permissions.json', overwrites);

    return {
      success: true,
      itemCount: overwrites.length,
      filesWritten: ['permissions.json'],
      warnings: [],
    };
  }
}
