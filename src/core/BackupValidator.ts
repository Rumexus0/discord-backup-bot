import fsp from 'node:fs/promises';
import path from 'node:path';
import type { BackupCategory } from '../config/constants.js';
import type { BackupManifest, BackupMetadata } from '../types/backup.js';
import type { BackupRecord } from '../types/database.js';
import { computeManifestChecksum, sha256File } from '../utils/checksums.js';
import {
  assetsBackupSchema,
  backupManifestSchema,
  backupMetadataSchema,
  channelsFileSchema,
  emojisFileSchema,
  messagesIndexSchema,
  permissionsFileSchema,
  rolesFileSchema,
  serverBackupSchema,
  stickersFileSchema,
  threadsIndexSchema,
} from '../utils/schemas.js';
import { FileManager } from '../storage/FileManager.js';
import { JsonStorage } from '../storage/JsonStorage.js';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  metadata?: BackupMetadata;
  manifest?: BackupManifest;
}

const CATEGORY_FILE_SCHEMAS: Record<BackupCategory, { file: string; schema: Parameters<typeof JsonStorage.readJson>[2] }> = {
  server: { file: 'server.json', schema: serverBackupSchema },
  roles: { file: 'roles.json', schema: rolesFileSchema },
  channels: { file: 'channels.json', schema: channelsFileSchema },
  permissions: { file: 'permissions.json', schema: permissionsFileSchema },
  emojis: { file: 'emojis.json', schema: emojisFileSchema },
  stickers: { file: 'stickers.json', schema: stickersFileSchema },
  messages: { file: 'messages/index.json', schema: messagesIndexSchema },
  threads: { file: 'threads/index.json', schema: threadsIndexSchema },
  assets: { file: 'assets/index.json', schema: assetsBackupSchema },
};

export class BackupValidator {
  public async validateDirectory(
    backupDir: string,
    dbRecord?: BackupRecord | null,
  ): Promise<ValidationResult> {
    const errors: string[] = [];

    let metadata: BackupMetadata | undefined;
    try {
      metadata = await JsonStorage.readJson(
        backupDir,
        'metadata.json',
        backupMetadataSchema,
      );
    } catch (err) {
      errors.push(`metadata.json: ${err instanceof Error ? err.message : String(err)}`);
    }

    let manifest: BackupManifest | undefined;
    try {
      manifest = await JsonStorage.readJson(
        backupDir,
        'manifest.json',
        backupManifestSchema,
      );
    } catch (err) {
      errors.push(`manifest.json: ${err instanceof Error ? err.message : String(err)}`);
    }

    if (metadata && manifest) {
      if (metadata.backupId !== manifest.backupId) {
        errors.push(`backupId mismatch between metadata (${metadata.backupId}) and manifest (${manifest.backupId})`);
      }
      if (metadata.guildId !== manifest.guildId) {
        errors.push(`guildId mismatch between metadata (${metadata.guildId}) and manifest (${manifest.guildId})`);
      }
    }

    if (manifest) {
      if (manifest.totalFiles !== manifest.files.length) {
        errors.push(
          `Manifest totalFiles mismatch: declared ${manifest.totalFiles}, found ${manifest.files.length}`,
        );
      }

      const declaredSizeSum = manifest.files.reduce((sum, f) => sum + f.sizeBytes, 0);
      if (manifest.totalSizeBytes !== declaredSizeSum) {
        errors.push(
          `Manifest totalSizeBytes mismatch: declared ${manifest.totalSizeBytes}, sum is ${declaredSizeSum}`,
        );
      }

      const seenPaths = new Set<string>();
      for (const entry of manifest.files) {
        if (seenPaths.has(entry.path)) {
          errors.push(`Duplicate path listed in manifest: ${entry.path}`);
        }
        seenPaths.add(entry.path);
      }

      const recomputedManifestHash = computeManifestChecksum(manifest.files);
      if (recomputedManifestHash !== manifest.manifestChecksum) {
        errors.push('Manifest checksum verification failed (manifest may be tampered or corrupted)');
      }

      for (const entry of manifest.files) {
        let absPath: string;
        try {
          absPath = FileManager.resolveSafePath(backupDir, entry.path);
        } catch (err) {
          errors.push(`Unsafe path in manifest (${entry.path}): ${err instanceof Error ? err.message : String(err)}`);
          continue;
        }

        if (!(await FileManager.exists(absPath))) {
          errors.push(`Missing file listed in manifest: ${entry.path}`);
          continue;
        }

        const st = await fsp.stat(absPath);
        if (st.size !== entry.sizeBytes) {
          errors.push(`Size mismatch for ${entry.path}: expected ${entry.sizeBytes}, got ${st.size}`);
          continue;
        }

        const actualHash = await sha256File(absPath);
        if (actualHash !== entry.sha256) {
          errors.push(`SHA-256 checksum mismatch for ${entry.path}`);
        }
      }
    }

    if (metadata) {
      for (const catResult of metadata.categoryResults) {
        if (!catResult.success) continue;
        const spec = CATEGORY_FILE_SCHEMAS[catResult.category];
        if (!spec) continue;
        const filePath = path.join(backupDir, spec.file);
        if (!(await FileManager.exists(filePath))) {
          errors.push(`Expected category file missing: ${spec.file}`);
          continue;
        }
        try {
          await JsonStorage.readJson(backupDir, spec.file, spec.schema);
        } catch (err) {
          errors.push(`Schema validation failed for ${spec.file}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    }

    if (dbRecord && manifest) {
      if (dbRecord.id !== manifest.backupId) {
        errors.push(`SQLite backup ID (${dbRecord.id}) does not match manifest (${manifest.backupId})`);
      }
      if (dbRecord.guildId !== manifest.guildId) {
        errors.push(`SQLite guild ID (${dbRecord.guildId}) does not match manifest (${manifest.guildId})`);
      }
      if (
        dbRecord.manifestChecksum &&
        dbRecord.manifestChecksum !== manifest.manifestChecksum
      ) {
        errors.push('SQLite manifest checksum does not match JSON manifest checksum');
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      metadata,
      manifest,
    };
  }
}
