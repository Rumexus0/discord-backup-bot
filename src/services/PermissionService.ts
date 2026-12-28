import { PermissionsBitField, type GuildMember } from 'discord.js';
import type { GuildSettingsRecord } from '../types/database.js';

export type BackupAction =
  | 'create'
  | 'list'
  | 'info'
  | 'restore'
  | 'transfer'
  | 'delete'
  | 'export'
  | 'import'
  | 'compare'
  | 'settings'
  | 'help';

export interface PermissionActor {
  userId: string;
  guildOwnerId: string;
  isAdministrator: boolean;
  isManageGuild: boolean;
  roleIds: string[];
}

export class PermissionService {
  private readonly ownerIds: Set<string>;

  constructor(ownerIds: readonly string[] = []) {
    this.ownerIds = new Set(ownerIds);
  }

  public actorFromMember(member: GuildMember): PermissionActor {
    const perms = member.permissions;
    return {
      userId: member.id,
      guildOwnerId: member.guild.ownerId,
      isAdministrator: perms.has(PermissionsBitField.Flags.Administrator),
      isManageGuild: perms.has(PermissionsBitField.Flags.ManageGuild),
      roleIds: [...member.roles.cache.keys()],
    };
  }

  public canExecute(
    action: BackupAction,
    actor: PermissionActor,
    settings?: Pick<GuildSettingsRecord, 'allowedRoleIds'>,
  ): boolean {
    if (action === 'help') {
      return true;
    }

    if (this.ownerIds.has(actor.userId) || actor.userId === actor.guildOwnerId) {
      return true;
    }

    if (actor.isAdministrator) {
      return true;
    }

    // Destructive actions strictly require Administrator, guild owner, or configured bot owner
    if (
      action === 'restore' ||
      action === 'transfer' ||
      action === 'delete' ||
      action === 'settings' ||
      action === 'import'
    ) {
      return false;
    }

    // Read/create/export/compare allowed for ManageGuild or explicitly allowed roles
    if (actor.isManageGuild) {
      return true;
    }

    if (settings?.allowedRoleIds && settings.allowedRoleIds.length > 0) {
      const allowed = new Set(settings.allowedRoleIds);
      return actor.roleIds.some((id) => allowed.has(id));
    }

    return false;
  }

  public canManageRole(botHighestPosition: number, targetRolePosition: number, managed: boolean): boolean {
    if (managed) {
      return false;
    }
    return botHighestPosition > targetRolePosition;
  }
}
