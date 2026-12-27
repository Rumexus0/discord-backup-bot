import { StickerFormatType } from 'discord.js';
import { FileManager } from '../../storage/FileManager.js';
import { JsonStorage } from '../../storage/JsonStorage.js';
import { ValidationService } from '../../services/ValidationService.js';
import type { AssetBackupEntry, AssetsBackupData } from '../../types/backup.js';
import { sha256Buffer } from '../../utils/checksums.js';
import { sanitizeFileName, withRetry } from '../../utils/helpers.js';
import type { BackupCategoryHandler, BackupContext } from './types.js';

async function defaultFetchBuffer(
  url: string,
  maxBytes: number,
): Promise<{ buffer: Buffer; contentType: string | null }> {
  if (!ValidationService.isSafeHttpUrl(url)) {
    throw new Error(`Unsafe asset URL rejected: ${url}`);
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} downloading asset`);
    }
    const contentLength = res.headers.get('content-length');
    if (contentLength && Number(contentLength) > maxBytes) {
      throw new Error(`Asset exceeds maximum allowed size (${contentLength} > ${maxBytes})`);
    }
    const arr = await res.arrayBuffer();
    const buffer = Buffer.from(arr);
    if (buffer.byteLength > maxBytes) {
      throw new Error(`Asset exceeds maximum allowed size (${buffer.byteLength} > ${maxBytes})`);
    }
    return {
      buffer,
      contentType: res.headers.get('content-type'),
    };
  } finally {
    clearTimeout(timeout);
  }
}

export class AssetsBackupHandler implements BackupCategoryHandler {
  public readonly category = 'assets' as const;
  public readonly order = 90;

  public async execute(ctx: BackupContext) {
    const fetcher = ctx.shared.fetchBuffer ?? defaultFetchBuffer;
    const entries: AssetBackupEntry[] = [];
    const skipped: AssetsBackupData['skipped'] = [];
    const filesWritten: string[] = [];
    const warnings: string[] = [];

    const downloadAndSave = async (
      key: AssetBackupEntry['key'],
      sourceId: string,
      name: string,
      url: string | null,
      relativePath: string,
    ): Promise<void> => {
      if (!url) {
        return;
      }
      try {
        const { buffer, contentType } = await fetcher(url, ctx.maxAssetSizeBytes);
        await FileManager.writeBinarySafe(
          ctx.stagingDir,
          relativePath,
          buffer,
          ctx.maxAssetSizeBytes,
        );
        entries.push({
          key,
          sourceId,
          name,
          relativePath,
          contentType,
          sizeBytes: buffer.byteLength,
          sha256: sha256Buffer(buffer),
          originalUrl: url,
        });
        filesWritten.push(relativePath);
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        skipped.push({ key, sourceId, reason });
        warnings.push(`Skipped asset ${key}/${sourceId}: ${reason}`);
      }
    };

    const g = ctx.guild;
    await downloadAndSave(
      'icon',
      g.id,
      'icon',
      g.iconURL({ extension: g.icon?.startsWith('a_') ? 'gif' : 'png', size: 1024 }),
      `assets/server/icon.${g.icon?.startsWith('a_') ? 'gif' : 'png'}`,
    );
    await downloadAndSave(
      'banner',
      g.id,
      'banner',
      g.bannerURL({ extension: g.banner?.startsWith('a_') ? 'gif' : 'png', size: 1024 }),
      `assets/server/banner.${g.banner?.startsWith('a_') ? 'gif' : 'png'}`,
    );
    await downloadAndSave(
      'splash',
      g.id,
      'splash',
      g.splashURL({ extension: 'png', size: 1024 }),
      'assets/server/splash.png',
    );
    await downloadAndSave(
      'discoverySplash',
      g.id,
      'discoverySplash',
      g.discoverySplashURL({ extension: 'png', size: 1024 }),
      'assets/server/discovery_splash.png',
    );

    let emojis = [...(g.emojis?.cache?.values?.() ?? [])];
    if (emojis.length === 0 && typeof g.emojis?.fetch === 'function') {
      try {
        const fetchedEmojis = await withRetry(() => g.emojis.fetch());
        emojis = [...fetchedEmojis.values()];
      } catch (err) {
        warnings.push(
          `Could not fetch emojis for asset download: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
    for (const emoji of emojis) {
      const ext = emoji.animated ? 'gif' : 'png';
      const safeName = sanitizeFileName(emoji.name ?? emoji.id);
      await downloadAndSave(
        'emoji',
        emoji.id,
        emoji.name ?? emoji.id,
        emoji.imageURL({ extension: ext }),
        `assets/emojis/${emoji.id}_${safeName}.${ext}`,
      );
    }

    let stickers = [...(g.stickers?.cache?.values?.() ?? [])];
    if (stickers.length === 0 && typeof g.stickers?.fetch === 'function') {
      try {
        const fetchedStickers = await withRetry(() => g.stickers.fetch());
        stickers = [...fetchedStickers.values()];
      } catch (err) {
        warnings.push(
          `Could not fetch stickers for asset download: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
    for (const sticker of stickers) {
      const ext =
        sticker.format === StickerFormatType.Lottie
          ? 'json'
          : sticker.format === StickerFormatType.GIF
            ? 'gif'
            : 'png';
      const safeName = sanitizeFileName(sticker.name);
      await downloadAndSave(
        'sticker',
        sticker.id,
        sticker.name,
        sticker.url,
        `assets/stickers/${sticker.id}_${safeName}.${ext}`,
      );
    }

    const assetsData: AssetsBackupData = { entries, skipped };
    await JsonStorage.writeJson(ctx.stagingDir, 'assets/index.json', assetsData);
    filesWritten.push('assets/index.json');

    return {
      success: true,
      itemCount: entries.length,
      filesWritten,
      warnings,
    };
  }
}
