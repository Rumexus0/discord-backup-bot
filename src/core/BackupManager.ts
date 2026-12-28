import fsp from 'node:fs/promises';
import path from 'node:path';
import type { Guild } from 'discord.js';
import {
  APP_VERSION,
  BACKUP_SCHEMA_VERSION,
  DEFAULT_MESSAGE_LIMIT,
  type BackupStatus,
  type SupportedLanguage,
} from '../config/constants.js';
import { createDefaultBackupRegistry, type BackupCategoryRegistry } from '../backup/categories/index.js';
import type { BackupRepository } from '../database/repositories/BackupRepository.js';
import type { JobHistoryRepository } from '../database/repositories/JobHistoryRepository.js';
import type { LoggingService } from '../services/LoggingService.js';
import type { ProgressService } from '../services/ProgressService.js';
import { ValidationService } from '../services/ValidationService.js';
import { FileManager } from '../storage/FileManager.js';
import { JsonStorage } from '../storage/JsonStorage.js';
import { ZipStorage, type ZipExtractLimits } from '../storage/ZipStorage.js';
import type {
  BackupCategoryResult,
  BackupCategoryWarning,
  BackupManifest,
  BackupMetadata,
  BackupOptions,
  BackupSummaryResult,
  ManifestFileEntry,
} from '../types/backup.js';
import type { BackupRecord } from '../types/database.js';
import { computeManifestChecksum, sha256File } from '../utils/checksums.js';
import { AppError, ErrorCategory } from '../utils/errors.js';
import { generateBackupId, sanitizeFileName, sanitizeId } from '../utils/helpers.js';
import type { BackupValidator } from './BackupValidator.js';

export class BackupManager {
  private readonly activeGuildLocks = new Set<string>();

  constructor(
    private readonly deps: {
      backupRootDir: string;
      exportRootDir: string;
      tempRootDir: string;
      maxAssetSizeBytes: number;
      defaultMessageLimit?: number;
      backupRepo: BackupRepository;
      jobRepo: JobHistoryRepository;
      validator: BackupValidator;
      logger: LoggingService;
      registry?: BackupCategoryRegistry;
      fetchBuffer?: (url: string, maxBytes: number) => Promise<{ buffer: Buffer; contentType: string | null }>;
    },
  ) {}

  private get registry(): BackupCategoryRegistry {
    return this.deps.registry ?? createDefaultBackupRegistry();
  }

  public isGuildLocked(guildId: string): boolean {
    return this.activeGuildLocks.has(guildId);
  }

  public async createBackup(
    guild: Guild,
    options: BackupOptions,
    progress?: ProgressService,
  ): Promise<BackupSummaryResult> {
    const guildId = sanitizeId(guild.id, 'guildId');
    if (this.activeGuildLocks.has(guildId)) {
      throw new AppError(
        ErrorCategory.CONCURRENCY,
        'BACKUP_ALREADY_RUNNING',
        `A backup is already running for guild ${guildId}`,
      );
    }

    this.activeGuildLocks.add(guildId);
    const startTime = Date.now();
    const backupId = generateBackupId();
    const stagingDir = path.join(this.deps.tempRootDir, backupId);
    const finalDir = FileManager.resolveSafePath(
      this.deps.backupRootDir,
      path.join(guildId, backupId),
    );

    let movedToFinal = false;
    let committed = false;

    const jobId = this.deps.jobRepo.start({
      guildId,
      backupId,
      jobType: options.isAutomatic ? 'auto_backup' : 'backup',
      startedBy: options.createdBy,
      details: JSON.stringify({ type: options.type, name: options.name ?? backupId }),
    });

    try {
      const { categories, invalid } = ValidationService.resolveCategories(
        options.type,
        options.categories,
      );
      if (invalid.length > 0 || categories.length === 0) {
        throw new AppError(
          ErrorCategory.VALIDATION,
          'INVALID_CATEGORIES',
          `Invalid categories: ${invalid.join(', ')}`,
          { details: { invalid } },
        );
      }

      await FileManager.ensureDir(stagingDir);

      const orderedHandlers = this.registry.getOrdered(categories);
      const categoryResults: BackupCategoryResult[] = [];
      const warnings: BackupCategoryWarning[] = [];

      const ctx = {
        guild,
        stagingDir,
        backupId,
        language: options.language,
        maxAssetSizeBytes: this.deps.maxAssetSizeBytes,
        messageOptions: {
          limitPerChannel: ValidationService.clampMessageLimit(
            options.messageOptions?.limitPerChannel,
            this.deps.defaultMessageLimit ?? DEFAULT_MESSAGE_LIMIT,
          ),
          afterTimestamp: options.messageOptions?.afterTimestamp ?? null,
          beforeTimestamp: options.messageOptions?.beforeTimestamp ?? null,
          channelIds: options.messageOptions?.channelIds ?? null,
        },
        shared: {
          fetchBuffer: this.deps.fetchBuffer,
        },
      };

      for (const handler of orderedHandlers) {
        await progress?.update(handler.category, 'in_progress');
        const catStart = Date.now();
        try {
          const result = await handler.execute(ctx);
          categoryResults.push({
            category: handler.category,
            durationMs: Date.now() - catStart,
            ...result,
          });
          for (const w of result.warnings) {
            warnings.push({ category: handler.category, code: 'CATEGORY_WARNING', message: w });
          }
          await progress?.update(handler.category, 'completed', String(result.itemCount));
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          categoryResults.push({
            category: handler.category,
            success: false,
            itemCount: 0,
            durationMs: Date.now() - catStart,
            filesWritten: [],
            warnings: [],
            error: message,
          });
          warnings.push({ category: handler.category, code: 'CATEGORY_FAILED', message });
          await progress?.update(handler.category, 'failed', message);
          this.deps.logger.warn(`Backup category "${handler.category}" failed`, {
            guildId,
            backupId,
            error: message,
          });
        }
      }

      const successCount = categoryResults.filter((r) => r.success).length;
      const failCount = categoryResults.length - successCount;
      let status: BackupStatus = 'completed';
      if (successCount === 0) {
        status = 'failed';
      } else if (failCount > 0) {
        status = 'partial';
      }

      if (status === 'failed') {
        throw new AppError(
          ErrorCategory.UNKNOWN,
          'ALL_CATEGORIES_FAILED',
          'All selected backup categories failed',
        );
      }

      const createdAt = new Date().toISOString();
      const durationMs = Date.now() - startTime;
      const apiLimitations = [
        'Original message IDs cannot be preserved.',
        'Messages are re-sent by the bot with author attribution.',
        'Original message timestamps cannot be backdated.',
        'Managed roles and roles above the bot cannot be recreated/edited.',
        'Some guild settings (vanity URL, boost tier, webhooks) cannot be restored.',
      ];

      const metadata: BackupMetadata = {
        backupId,
        guildId,
        guildName: guild.name,
        name: (options.name?.trim() || backupId).slice(0, 100),
        type: options.type,
        categories,
        createdBy: options.createdBy,
        createdAt,
        schemaVersion: BACKUP_SCHEMA_VERSION,
        appVersion: APP_VERSION,
        language: options.language,
        status,
        durationMs,
        totalSizeBytes: 0,
        warnings,
        categoryResults,
        isAutomatic: Boolean(options.isAutomatic),
        apiLimitations,
      };

      await JsonStorage.writeJson(stagingDir, 'metadata.json', metadata);

      const files = await FileManager.listFilesRecursive(stagingDir);
      const manifestFiles: ManifestFileEntry[] = [];
      let nonMetaSizeBytes = 0;

      for (const rel of files) {
        if (rel === 'manifest.json' || rel === 'metadata.json') continue;
        const abs = FileManager.resolveSafePath(stagingDir, rel);
        const st = await fsp.stat(abs);
        const hash = await sha256File(abs);
        manifestFiles.push({
          path: rel,
          sizeBytes: st.size,
          sha256: hash,
        });
        nonMetaSizeBytes += st.size;
      }

      // Stabilize metadata.json totalSizeBytes so metadata.totalSizeBytes === manifest.totalSizeBytes
      const metaAbs = FileManager.resolveSafePath(stagingDir, 'metadata.json');
      let metaStat = await fsp.stat(metaAbs);
      let totalSizeBytes = nonMetaSizeBytes + metaStat.size;
      for (let i = 0; i < 3; i += 1) {
        metadata.totalSizeBytes = totalSizeBytes;
        await JsonStorage.writeJson(stagingDir, 'metadata.json', metadata);
        metaStat = await fsp.stat(metaAbs);
        const nextTotal = nonMetaSizeBytes + metaStat.size;
        if (nextTotal === totalSizeBytes) {
          break;
        }
        totalSizeBytes = nextTotal;
      }

      const metaHash = await sha256File(metaAbs);
      manifestFiles.push({
        path: 'metadata.json',
        sizeBytes: metaStat.size,
        sha256: metaHash,
      });
      manifestFiles.sort((a, b) => a.path.localeCompare(b.path));

      const manifest: BackupManifest = {
        schemaVersion: BACKUP_SCHEMA_VERSION,
        appVersion: APP_VERSION,
        backupId,
        guildId,
        createdAt,
        totalFiles: manifestFiles.length,
        totalSizeBytes,
        files: manifestFiles,
        manifestChecksum: computeManifestChecksum(manifestFiles),
      };

      await JsonStorage.writeJson(stagingDir, 'manifest.json', manifest);

      // Verify staged backup before committing
      const validation = await this.deps.validator.validateDirectory(stagingDir);
      if (!validation.valid) {
        throw new AppError(
          ErrorCategory.VALIDATION,
          'STAGED_BACKUP_INVALID',
          `Staged backup failed verification: ${validation.errors.join('; ')}`,
        );
      }

      // Atomic commit to permanent storage
      await FileManager.moveDirectory(stagingDir, finalDir);
      movedToFinal = true;

      // Persist JSON database metadata record
      this.deps.backupRepo.create({
        id: backupId,
        guildId,
        name: metadata.name,
        type: metadata.type,
        categories: metadata.categories,
        status: metadata.status,
        sizeBytes: manifest.totalSizeBytes,
        directoryPath: finalDir,
        manifestChecksum: manifest.manifestChecksum,
        createdBy: options.createdBy,
        isAutomatic: metadata.isAutomatic,
        durationMs,
        errorMessage: failCount > 0 ? `${failCount} categories failed` : null,
        createdAt,
      });
      committed = true;

      this.deps.jobRepo.finish(jobId, {
        status: status === 'partial' ? 'partial' : 'completed',
        durationMs,
        errorMessage: failCount > 0 ? `${failCount} categories failed` : null,
      });

      this.deps.logger.info('Backup created successfully', {
        guildId,
        backupId,
        type: options.type,
        status,
        sizeBytes: manifest.totalSizeBytes,
        durationMs,
      });

      return { metadata, manifest, directoryPath: finalDir };
    } catch (err) {
      const durationMs = Date.now() - startTime;
      const message = err instanceof Error ? err.message : String(err);
      await FileManager.removeDirectory(stagingDir).catch(() => undefined);
      if (movedToFinal && !committed) {
        await FileManager.removeDirectory(finalDir).catch(() => undefined);
      }

      this.deps.jobRepo.finish(jobId, {
        status: 'failed',
        durationMs,
        errorMessage: message,
      });

      this.deps.logger.error('Backup failed', { guildId, backupId, error: message });
      throw err;
    } finally {
      this.activeGuildLocks.delete(guildId);
    }
  }

  public async deleteBackup(guildId: string, backupId: string, userId: string): Promise<boolean> {
    const safeGuildId = sanitizeId(guildId, 'guildId');
    const safeBackupId = sanitizeId(backupId, 'backupId');
    const record = this.deps.backupRepo.findByGuildAndId(safeGuildId, safeBackupId);
    if (!record) {
      return false;
    }

    const startTime = Date.now();
    const jobId = this.deps.jobRepo.start({
      guildId: safeGuildId,
      backupId: safeBackupId,
      jobType: 'delete',
      startedBy: userId,
    });

    try {
      await FileManager.removeDirectory(record.directoryPath);
      this.deps.backupRepo.markDeleted(safeBackupId);
      this.deps.jobRepo.finish(jobId, {
        status: 'completed',
        durationMs: Date.now() - startTime,
      });
      this.deps.logger.audit({
        guildId: safeGuildId,
        userId,
        action: 'backup.delete',
        targetId: safeBackupId,
        status: 'success',
      });
      return true;
    } catch (err) {
      this.deps.jobRepo.finish(jobId, {
        status: 'failed',
        durationMs: Date.now() - startTime,
        errorMessage: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  }

  public async exportBackupToZip(
    guildId: string,
    backupId: string,
    userId: string,
  ): Promise<{ zipPath: string; fileName: string; sizeBytes: number }> {
    const safeGuildId = sanitizeId(guildId, 'guildId');
    const safeBackupId = sanitizeId(backupId, 'backupId');
    const record = this.deps.backupRepo.findByGuildAndId(safeGuildId, safeBackupId);
    if (!record) {
      throw new AppError(
        ErrorCategory.VALIDATION,
        'BACKUP_NOT_FOUND',
        `Backup ${safeBackupId} not found`,
      );
    }

    const validation = await this.deps.validator.validateDirectory(record.directoryPath, record);
    if (!validation.valid) {
      throw new AppError(
        ErrorCategory.VALIDATION,
        'BACKUP_INVALID',
        `Backup integrity check failed: ${validation.errors.join('; ')}`,
      );
    }

    const fileName = `${sanitizeFileName(safeGuildId)}_${sanitizeFileName(safeBackupId)}.zip`;
    const outputZipPath = FileManager.resolveSafePath(this.deps.exportRootDir, fileName);

    const startTime = Date.now();
    const jobId = this.deps.jobRepo.start({
      guildId: safeGuildId,
      backupId: safeBackupId,
      jobType: 'export',
      startedBy: userId,
    });

    try {
      const result = await ZipStorage.createZip(record.directoryPath, outputZipPath);
      this.deps.jobRepo.finish(jobId, {
        status: 'completed',
        durationMs: Date.now() - startTime,
        details: JSON.stringify({ fileName, sizeBytes: result.sizeBytes }),
      });
      this.deps.logger.audit({
        guildId: safeGuildId,
        userId,
        action: 'backup.export',
        targetId: safeBackupId,
        status: 'success',
      });
      return { ...result, fileName };
    } catch (err) {
      this.deps.jobRepo.finish(jobId, {
        status: 'failed',
        durationMs: Date.now() - startTime,
        errorMessage: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  }

  public async importBackupFromZip(
    guildId: string,
    zipPath: string,
    userId: string,
    options?: {
      customName?: string;
      language?: SupportedLanguage;
      limits?: ZipExtractLimits;
    },
  ): Promise<BackupRecord> {
    const safeGuildId = sanitizeId(guildId, 'guildId');
    const newBackupId = generateBackupId();
    const extractDir = path.join(this.deps.tempRootDir, `import_${newBackupId}`);
    const finalDir = FileManager.resolveSafePath(
      this.deps.backupRootDir,
      path.join(safeGuildId, newBackupId),
    );

    const startTime = Date.now();
    let importMovedToFinal = false;
    let importCommitted = false;

    const jobId = this.deps.jobRepo.start({
      guildId: safeGuildId,
      backupId: newBackupId,
      jobType: 'import',
      startedBy: userId,
    });

    try {
      await ZipStorage.extractZipSafely(zipPath, extractDir, options?.limits);

      const validation = await this.deps.validator.validateDirectory(extractDir);
      if (!validation.valid || !validation.metadata || !validation.manifest) {
        throw new AppError(
          ErrorCategory.VALIDATION,
          'IMPORT_VALIDATION_FAILED',
          `Imported backup failed validation: ${validation.errors.join('; ')}`,
        );
      }

      if (validation.metadata.status === 'failed') {
        throw new AppError(
          ErrorCategory.VALIDATION,
          'IMPORT_FAILED_BACKUP_REJECTED',
          'Cannot import a backup marked as failed',
        );
      }

      // Rewrite metadata & manifest identity so it binds cleanly to the target guild & new backup ID
      const metadata: BackupMetadata = {
        ...validation.metadata,
        backupId: newBackupId,
        guildId: safeGuildId,
        name: (options?.customName?.trim() || `${validation.metadata.name} (imported)`).slice(0, 100),
        createdBy: userId,
        language: options?.language ?? validation.metadata.language,
      };
      await JsonStorage.writeJson(extractDir, 'metadata.json', metadata);

      const files = await FileManager.listFilesRecursive(extractDir);
      const manifestFiles: ManifestFileEntry[] = [];
      let totalSizeBytes = 0;
      for (const rel of files) {
        if (rel === 'manifest.json') continue;
        const abs = FileManager.resolveSafePath(extractDir, rel);
        const st = await fsp.stat(abs);
        const hash = await sha256File(abs);
        manifestFiles.push({ path: rel, sizeBytes: st.size, sha256: hash });
        totalSizeBytes += st.size;
      }

      const manifest: BackupManifest = {
        schemaVersion: metadata.schemaVersion,
        appVersion: APP_VERSION,
        backupId: newBackupId,
        guildId: safeGuildId,
        createdAt: metadata.createdAt,
        totalFiles: manifestFiles.length,
        totalSizeBytes,
        files: manifestFiles,
        manifestChecksum: computeManifestChecksum(manifestFiles),
      };
      await JsonStorage.writeJson(extractDir, 'manifest.json', manifest);

      await FileManager.moveDirectory(extractDir, finalDir);
      importMovedToFinal = true;

      const record = this.deps.backupRepo.create({
        id: newBackupId,
        guildId: safeGuildId,
        name: metadata.name,
        type: metadata.type,
        categories: metadata.categories,
        status: metadata.status,
        sizeBytes: totalSizeBytes,
        directoryPath: finalDir,
        manifestChecksum: manifest.manifestChecksum,
        createdBy: userId,
        isAutomatic: false,
        durationMs: Date.now() - startTime,
        errorMessage: null,
        createdAt: metadata.createdAt,
      });
      importCommitted = true;

      this.deps.jobRepo.finish(jobId, {
        status: 'completed',
        durationMs: Date.now() - startTime,
      });
      this.deps.logger.audit({
        guildId: safeGuildId,
        userId,
        action: 'backup.import',
        targetId: newBackupId,
        status: 'success',
      });

      return record;
    } catch (err) {
      await FileManager.removeDirectory(extractDir).catch(() => undefined);
      if (importMovedToFinal && !importCommitted) {
        await FileManager.removeDirectory(finalDir).catch(() => undefined);
      }
      this.deps.jobRepo.finish(jobId, {
        status: 'failed',
        durationMs: Date.now() - startTime,
        errorMessage: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  }

  public async cloneBackupToGuild(
    sourceGuildId: string,
    backupId: string,
    targetGuildId: string,
    userId: string,
    options?: { customName?: string; language?: SupportedLanguage },
  ): Promise<BackupRecord> {
    const safeSourceId = sanitizeId(sourceGuildId, 'sourceGuildId');
    const safeBackupId = sanitizeId(backupId, 'backupId');
    const safeTargetId = sanitizeId(targetGuildId, 'targetGuildId');

    const source = this.deps.backupRepo.findByGuildAndId(safeSourceId, safeBackupId);
    if (!source) {
      throw new AppError(
        ErrorCategory.VALIDATION,
        'BACKUP_NOT_FOUND',
        `Backup ${safeBackupId} not found for guild ${safeSourceId}`,
      );
    }

    const validation = await this.deps.validator.validateDirectory(source.directoryPath, source);
    if (!validation.valid || !validation.metadata) {
      throw new AppError(
        ErrorCategory.VALIDATION,
        'BACKUP_VALIDATION_FAILED',
        `Source backup validation failed: ${validation.errors.join('; ')}`,
      );
    }
    if (validation.metadata.status === 'failed') {
      throw new AppError(
        ErrorCategory.VALIDATION,
        'TRANSFER_FAILED_BACKUP_REJECTED',
        'Cannot transfer a backup marked as failed',
      );
    }

    const newBackupId = generateBackupId();
    const stagingDir = path.join(this.deps.tempRootDir, `transfer_${newBackupId}`);
    const finalDir = FileManager.resolveSafePath(
      this.deps.backupRootDir,
      path.join(safeTargetId, newBackupId),
    );
    let movedToFinal = false;
    let committed = false;
    const startTime = Date.now();

    try {
      await FileManager.ensureDir(stagingDir);
      await fsp.cp(source.directoryPath, stagingDir, { recursive: true });

      const metadata: BackupMetadata = {
        ...validation.metadata,
        backupId: newBackupId,
        guildId: safeTargetId,
        name: (options?.customName?.trim() || `${validation.metadata.name} (transfer)`).slice(0, 100),
        createdBy: userId,
        language: options?.language ?? validation.metadata.language,
      };
      await JsonStorage.writeJson(stagingDir, 'metadata.json', metadata);

      const files = await FileManager.listFilesRecursive(stagingDir);
      const manifestFiles: ManifestFileEntry[] = [];
      let totalSizeBytes = 0;
      for (const rel of files) {
        if (rel === 'manifest.json') continue;
        const abs = FileManager.resolveSafePath(stagingDir, rel);
        const st = await fsp.stat(abs);
        const hash = await sha256File(abs);
        manifestFiles.push({ path: rel, sizeBytes: st.size, sha256: hash });
        totalSizeBytes += st.size;
      }

      const manifest: BackupManifest = {
        schemaVersion: metadata.schemaVersion,
        appVersion: APP_VERSION,
        backupId: newBackupId,
        guildId: safeTargetId,
        createdAt: metadata.createdAt,
        totalFiles: manifestFiles.length,
        totalSizeBytes,
        files: manifestFiles,
        manifestChecksum: computeManifestChecksum(manifestFiles),
      };
      await JsonStorage.writeJson(stagingDir, 'manifest.json', manifest);

      await FileManager.moveDirectory(stagingDir, finalDir);
      movedToFinal = true;

      const record = this.deps.backupRepo.create({
        id: newBackupId,
        guildId: safeTargetId,
        name: metadata.name,
        type: metadata.type,
        categories: metadata.categories,
        status: metadata.status,
        sizeBytes: totalSizeBytes,
        directoryPath: finalDir,
        manifestChecksum: manifest.manifestChecksum,
        createdBy: userId,
        isAutomatic: false,
        durationMs: Date.now() - startTime,
        errorMessage: null,
        createdAt: metadata.createdAt,
      });
      committed = true;

      this.deps.logger.audit({
        guildId: safeTargetId,
        userId,
        action: 'backup.transfer',
        targetId: newBackupId,
        status: 'success',
        details: { sourceGuildId: safeSourceId, sourceBackupId: safeBackupId },
      });

      return record;
    } catch (err) {
      await FileManager.removeDirectory(stagingDir).catch(() => undefined);
      if (movedToFinal && !committed) {
        await FileManager.removeDirectory(finalDir).catch(() => undefined);
      }
      throw err;
    }
  }
}
