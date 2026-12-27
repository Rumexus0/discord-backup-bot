import { JsonStorage } from '../../storage/JsonStorage.js';
import type { RoleBackupData } from '../../types/backup.js';
import { withRetry } from '../../utils/helpers.js';
import type { BackupCategoryHandler, BackupContext } from './types.js';

export class RolesBackupHandler implements BackupCategoryHandler {
  public readonly category = 'roles' as const;
  public readonly order = 20;

  public async execute(ctx: BackupContext) {
    const rolesCollection = await withRetry(() => ctx.guild.roles.fetch());
    const roles: RoleBackupData[] = [];
    const warnings: string[] = [];

    for (const role of rolesCollection.values()) {
      if (!role) continue;
      roles.push({
        id: role.id,
        name: role.name,
        color: role.color,
        hoist: role.hoist,
        position: role.position,
        rawPosition: role.rawPosition,
        permissions: role.permissions.bitfield.toString(),
        managed: role.managed,
        mentionable: role.mentionable,
        unicodeEmoji: role.unicodeEmoji ?? null,
        iconHash: role.icon ?? null,
        tags: role.tags
          ? {
              botId: role.tags.botId ?? null,
              integrationId: role.tags.integrationId ?? null,
              premiumSubscriberRole: role.tags.premiumSubscriberRole ?? false,
              subscriptionListingId: role.tags.subscriptionListingId ?? null,
              availableForPurchase: role.tags.availableForPurchase ?? false,
              guildConnections: role.tags.guildConnections ?? false,
            }
          : null,
        isEveryone: role.id === ctx.guild.id,
      });

      if (role.managed) {
        warnings.push(`Managed role "${role.name}" recorded as metadata only`);
      }
    }

    roles.sort((a, b) => a.rawPosition - b.rawPosition);
    await JsonStorage.writeJson(ctx.stagingDir, 'roles.json', roles);

    return {
      success: true,
      itemCount: roles.length,
      filesWritten: ['roles.json'],
      warnings,
    };
  }
}
