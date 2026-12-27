import { describe, expect, it } from 'vitest';
import { PermissionService } from '../src/services/PermissionService.js';

describe('PermissionService', () => {
  const perms = new PermissionService(['999999999999999999']);
  const ownerId = '100000000000000001';

  it('allows guild owner, bot owner, and administrators for all actions', () => {
    const guildOwner = {
      userId: ownerId,
      guildOwnerId: ownerId,
      isAdministrator: false,
      isManageGuild: false,
      roleIds: [],
    };
    const botOwner = {
      userId: '999999999999999999',
      guildOwnerId: ownerId,
      isAdministrator: false,
      isManageGuild: false,
      roleIds: [],
    };
    const admin = {
      userId: '300000000000000001',
      guildOwnerId: ownerId,
      isAdministrator: true,
      isManageGuild: false,
      roleIds: [],
    };

    for (const actor of [guildOwner, botOwner, admin]) {
      expect(perms.canExecute('create', actor)).toBe(true);
      expect(perms.canExecute('restore', actor)).toBe(true);
      expect(perms.canExecute('delete', actor)).toBe(true);
      expect(perms.canExecute('settings', actor)).toBe(true);
    }
  });

  it('blocks ManageGuild and allowed roles from destructive actions', () => {
    const manager = {
      userId: '400000000000000001',
      guildOwnerId: ownerId,
      isAdministrator: false,
      isManageGuild: true,
      roleIds: ['500000000000000001'],
    };

    expect(perms.canExecute('create', manager)).toBe(true);
    expect(perms.canExecute('list', manager)).toBe(true);
    expect(perms.canExecute('restore', manager)).toBe(false);
    expect(perms.canExecute('delete', manager)).toBe(false);
    expect(perms.canExecute('import', manager)).toBe(false);
    expect(perms.canExecute('settings', manager)).toBe(false);
  });

  it('denies regular members unless granted via allowedRoleIds for non-destructive actions', () => {
    const member = {
      userId: '600000000000000001',
      guildOwnerId: ownerId,
      isAdministrator: false,
      isManageGuild: false,
      roleIds: ['700000000000000001'],
    };
    expect(perms.canExecute('create', member)).toBe(false);
    expect(perms.canExecute('help', member)).toBe(true);
    expect(
      perms.canExecute('create', member, { allowedRoleIds: ['700000000000000001'] }),
    ).toBe(true);
  });

  it('respects bot role hierarchy and managed role flag', () => {
    expect(perms.canManageRole(10, 5, false)).toBe(true);
    expect(perms.canManageRole(10, 10, false)).toBe(false);
    expect(perms.canManageRole(10, 12, false)).toBe(false);
    expect(perms.canManageRole(100, 1, true)).toBe(false);
  });
});
