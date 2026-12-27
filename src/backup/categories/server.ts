import { JsonStorage } from '../../storage/JsonStorage.js';
import type { ServerBackupData } from '../../types/backup.js';
import type { BackupCategoryHandler, BackupContext } from './types.js';

export class ServerBackupHandler implements BackupCategoryHandler {
  public readonly category = 'server' as const;
  public readonly order = 10;

  public async execute(ctx: BackupContext) {
    const g = ctx.guild;
    const unrestorableFields: string[] = [
      'ownerId',
      'memberCount',
      'premiumTier',
      'features',
    ];
    if (g.vanityURLCode) {
      unrestorableFields.push('vanityURLCode');
    }

    const data: ServerBackupData = {
      id: g.id,
      name: g.name,
      description: g.description ?? null,
      verificationLevel: g.verificationLevel,
      defaultMessageNotifications: g.defaultMessageNotifications,
      explicitContentFilter: g.explicitContentFilter,
      afkChannelId: g.afkChannelId ?? null,
      afkTimeout: g.afkTimeout,
      systemChannelId: g.systemChannelId ?? null,
      systemChannelFlags: g.systemChannelFlags.bitfield.toString(),
      rulesChannelId: g.rulesChannelId ?? null,
      publicUpdatesChannelId: g.publicUpdatesChannelId ?? null,
      safetyAlertsChannelId: g.safetyAlertsChannelId ?? null,
      preferredLocale: g.preferredLocale,
      nsfwLevel: g.nsfwLevel,
      mfaLevel: g.mfaLevel,
      premiumTier: g.premiumTier,
      premiumProgressBarEnabled: g.premiumProgressBarEnabled,
      features: [...g.features],
      iconHash: g.icon ?? null,
      bannerHash: g.banner ?? null,
      splashHash: g.splash ?? null,
      discoverySplashHash: g.discoverySplash ?? null,
      vanityURLCode: g.vanityURLCode ?? null,
      ownerId: g.ownerId,
      memberCount: g.memberCount,
      unrestorableFields,
    };

    await JsonStorage.writeJson(ctx.stagingDir, 'server.json', data);

    return {
      success: true,
      itemCount: 1,
      filesWritten: ['server.json'],
      warnings: unrestorableFields.length > 0
        ? [`Unrestorable server fields recorded: ${unrestorableFields.join(', ')}`]
        : [],
    };
  }
}
