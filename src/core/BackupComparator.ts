import { FileManager } from '../storage/FileManager.js';
import { JsonStorage } from '../storage/JsonStorage.js';
import type { BackupComparisonResult, RestoreDiffItem } from '../types/restore.js';
import {
  channelsFileSchema,
  emojisFileSchema,
  permissionsFileSchema,
  rolesFileSchema,
  serverBackupSchema,
  stickersFileSchema,
} from '../utils/schemas.js';

async function readIfExists<T>(
  dir: string,
  file: string,
  schema: Parameters<typeof JsonStorage.readJson<T>>[2],
): Promise<T | null> {
  const abs = FileManager.resolveSafePath(dir, file);
  if (!(await FileManager.exists(abs))) {
    return null;
  }
  return JsonStorage.readJson<T>(dir, file, schema);
}

export class BackupComparator {
  public async compare(
    leftDir: string,
    leftBackupId: string,
    rightDir: string,
    rightBackupId: string,
  ): Promise<BackupComparisonResult> {
    const server = await this.diffServer(leftDir, rightDir);
    const roles = await this.diffByKey(
      leftDir,
      rightDir,
      'roles.json',
      rolesFileSchema,
      (r) => r.name,
      (r) => r.name,
      (a, b) => {
        const changes: string[] = [];
        if (a.color !== b.color) changes.push(`color: ${a.color} -> ${b.color}`);
        if (a.permissions !== b.permissions) changes.push('permissions changed');
        if (a.hoist !== b.hoist) changes.push(`hoist: ${a.hoist} -> ${b.hoist}`);
        if (a.mentionable !== b.mentionable) changes.push(`mentionable: ${a.mentionable} -> ${b.mentionable}`);
        return changes;
      },
    );
    const channels = await this.diffByKey(
      leftDir,
      rightDir,
      'channels.json',
      channelsFileSchema,
      (c) => `${c.type}:${c.name}`,
      (c) => `#${c.name} (${c.typeName})`,
      (a, b) => {
        const changes: string[] = [];
        if (a.topic !== b.topic) changes.push('topic changed');
        if (a.nsfw !== b.nsfw) changes.push(`nsfw: ${a.nsfw} -> ${b.nsfw}`);
        if (a.rateLimitPerUser !== b.rateLimitPerUser) {
          changes.push(`slowmode: ${a.rateLimitPerUser} -> ${b.rateLimitPerUser}`);
        }
        if (a.bitrate !== b.bitrate) changes.push(`bitrate: ${a.bitrate} -> ${b.bitrate}`);
        if (a.userLimit !== b.userLimit) changes.push(`userLimit: ${a.userLimit} -> ${b.userLimit}`);
        return changes;
      },
    );
    const permissions = await this.diffByKey(
      leftDir,
      rightDir,
      'permissions.json',
      permissionsFileSchema,
      (p) => `${p.channelName}:${p.targetType}:${p.targetId}`,
      (p) => `${p.channelName} (${p.targetType}:${p.targetId})`,
      (a, b) => {
        const changes: string[] = [];
        if (a.allow !== b.allow) changes.push('allow changed');
        if (a.deny !== b.deny) changes.push('deny changed');
        return changes;
      },
    );
    const emojis = await this.diffByKey(
      leftDir,
      rightDir,
      'emojis.json',
      emojisFileSchema,
      (e) => e.name,
      (e) => `:${e.name}:`,
      (a, b) => {
        const changes: string[] = [];
        if (a.animated !== b.animated) changes.push(`animated: ${a.animated} -> ${b.animated}`);
        if (JSON.stringify(a.roles) !== JSON.stringify(b.roles)) changes.push('roles changed');
        return changes;
      },
    );
    const stickers = await this.diffByKey(
      leftDir,
      rightDir,
      'stickers.json',
      stickersFileSchema,
      (s) => s.name,
      (s) => s.name,
      (a, b) => {
        const changes: string[] = [];
        if (a.description !== b.description) changes.push('description changed');
        if (a.tags !== b.tags) changes.push('tags changed');
        return changes;
      },
    );

    const all = [...server, ...roles, ...channels, ...permissions, ...emojis, ...stickers];
    return {
      leftBackupId,
      rightBackupId,
      server,
      roles,
      channels,
      permissions,
      emojis,
      stickers,
      summary: {
        added: all.filter((i) => i.status === 'added').length,
        removed: all.filter((i) => i.status === 'removed').length,
        modified: all.filter((i) => i.status === 'modified').length,
      },
    };
  }

  private async diffServer(leftDir: string, rightDir: string): Promise<RestoreDiffItem[]> {
    const left = await readIfExists(leftDir, 'server.json', serverBackupSchema);
    const right = await readIfExists(rightDir, 'server.json', serverBackupSchema);
    if (!left || !right) {
      return [];
    }

    const diffs: RestoreDiffItem[] = [];
    const fields = [
      'name',
      'description',
      'verificationLevel',
      'defaultMessageNotifications',
      'explicitContentFilter',
      'afkTimeout',
      'preferredLocale',
      'nsfwLevel',
      'mfaLevel',
    ] as const;

    for (const field of fields) {
      if (left[field] !== right[field]) {
        diffs.push({
          key: field,
          name: field,
          status: 'modified',
          details: [`${String(left[field])} -> ${String(right[field])}`],
        });
      }
    }
    return diffs;
  }

  private async diffByKey<T>(
    leftDir: string,
    rightDir: string,
    fileName: string,
    schema: Parameters<typeof JsonStorage.readJson<T[]>>[2],
    keyFn: (item: T) => string,
    labelFn: (item: T) => string,
    compareFn: (left: T, right: T) => string[],
  ): Promise<RestoreDiffItem[]> {
    const leftArr = (await readIfExists<T[]>(leftDir, fileName, schema)) ?? [];
    const rightArr = (await readIfExists<T[]>(rightDir, fileName, schema)) ?? [];

    const leftMap = new Map<string, T>(leftArr.map((i) => [keyFn(i), i]));
    const rightMap = new Map<string, T>(rightArr.map((i) => [keyFn(i), i]));

    const diffs: RestoreDiffItem[] = [];

    for (const [key, rightItem] of rightMap.entries()) {
      const leftItem = leftMap.get(key);
      if (!leftItem) {
        diffs.push({ key, name: labelFn(rightItem), status: 'added' });
      } else {
        const changes = compareFn(leftItem, rightItem);
        if (changes.length > 0) {
          diffs.push({ key, name: labelFn(rightItem), status: 'modified', details: changes });
        }
      }
    }

    for (const [key, leftItem] of leftMap.entries()) {
      if (!rightMap.has(key)) {
        diffs.push({ key, name: labelFn(leftItem), status: 'removed' });
      }
    }

    return diffs;
  }
}
