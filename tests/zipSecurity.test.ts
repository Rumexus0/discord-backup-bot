import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ZipArchive } from 'archiver';
import { afterEach, describe, expect, it } from 'vitest';
import { ZipStorage } from '../src/storage/ZipStorage.js';
import { ErrorCategory, isAppError } from '../src/utils/errors.js';

async function createRawZip(
  zipPath: string,
  entries: Array<{ name: string; content: string }>,
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const out = fs.createWriteStream(zipPath);
    const archive = new ZipArchive({ zlib: { level: 6 } });
    out.on('close', () => resolve());
    out.on('error', reject);
    archive.on('error', reject);
    archive.pipe(out);
    for (const entry of entries) {
      archive.append(entry.content, { name: entry.name });
    }
    void archive.finalize();
  });
}

function buildSingleEntryZipWithRawName(fileName: string, content: string): Buffer {
  const nameBuf = Buffer.from(fileName, 'utf-8');
  const dataBuf = Buffer.from(content, 'utf-8');

  // Local file header
  const lfh = Buffer.alloc(30);
  lfh.writeUInt32LE(0x04034b50, 0); // signature
  lfh.writeUInt16LE(20, 4); // version needed
  lfh.writeUInt16LE(0, 6); // flags
  lfh.writeUInt16LE(0, 8); // compression (store)
  lfh.writeUInt16LE(0, 10); // mod time
  lfh.writeUInt16LE(0, 12); // mod date
  lfh.writeUInt32LE(0, 14); // crc32 (ignored by yauzl when validateCrc32 disabled or stored)
  lfh.writeUInt32LE(dataBuf.length, 18); // compressed size
  lfh.writeUInt32LE(dataBuf.length, 22); // uncompressed size
  lfh.writeUInt16LE(nameBuf.length, 26); // name length
  lfh.writeUInt16LE(0, 28); // extra length

  // Central directory header
  const cdh = Buffer.alloc(46);
  cdh.writeUInt32LE(0x02014b50, 0); // signature
  cdh.writeUInt16LE(20, 4); // version made by
  cdh.writeUInt16LE(20, 6); // version needed
  cdh.writeUInt16LE(0, 8); // flags
  cdh.writeUInt16LE(0, 10); // compression
  cdh.writeUInt16LE(0, 12);
  cdh.writeUInt16LE(0, 14);
  cdh.writeUInt32LE(0, 16); // crc32
  cdh.writeUInt32LE(dataBuf.length, 20);
  cdh.writeUInt32LE(dataBuf.length, 24);
  cdh.writeUInt16LE(nameBuf.length, 28);
  cdh.writeUInt16LE(0, 30); // extra length
  cdh.writeUInt16LE(0, 32); // comment length
  cdh.writeUInt16LE(0, 34); // disk number
  cdh.writeUInt16LE(0, 36); // internal attrs
  cdh.writeUInt32LE(0, 38); // external attrs
  cdh.writeUInt32LE(0, 42); // offset of local header

  const cdOffset = lfh.length + nameBuf.length + dataBuf.length;
  const cdSize = cdh.length + nameBuf.length;

  // End of central directory
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cdSize, 12);
  eocd.writeUInt32LE(cdOffset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([lfh, nameBuf, dataBuf, cdh, nameBuf, eocd]);
}

describe('ZipStorage security', () => {
  let tmpDir: string | undefined;

  afterEach(async () => {
    if (tmpDir) {
      await fsp.rm(tmpDir, { recursive: true, force: true });
      tmpDir = undefined;
    }
  });

  it('rejects zip-slip path traversal entries', async () => {
    tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'bkp-zip-'));
    const zipPath = path.join(tmpDir, 'slip.zip');
    await fsp.writeFile(zipPath, buildSingleEntryZipWithRawName('../evil.json', '{}'));

    try {
      await ZipStorage.extractZipSafely(zipPath, path.join(tmpDir, 'out'));
      expect.fail('Expected ZIP_SLIP_DETECTED');
    } catch (err) {
      expect(
        isAppError(err) &&
          err.category === ErrorCategory.SECURITY &&
          err.code === 'ZIP_SLIP_DETECTED',
      ).toBe(true);
    }
  });

  it('rejects disallowed file extensions', async () => {
    tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'bkp-zip-'));
    const zipPath = path.join(tmpDir, 'exe.zip');
    await createRawZip(zipPath, [{ name: 'payload.exe', content: 'MZ' }]);

    try {
      await ZipStorage.extractZipSafely(zipPath, path.join(tmpDir, 'out'));
      expect.fail('Expected ZIP_DISALLOWED_EXTENSION');
    } catch (err) {
      expect(isAppError(err) && err.code === 'ZIP_DISALLOWED_EXTENSION').toBe(true);
    }
  });

  it('enforces max entries and max uncompressed bytes limits', async () => {
    tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'bkp-zip-'));
    const zipPath = path.join(tmpDir, 'many.zip');
    await createRawZip(zipPath, [
      { name: 'a.json', content: 'a'.repeat(500) },
      { name: 'b.json', content: 'b'.repeat(500) },
      { name: 'c.json', content: 'c'.repeat(500) },
    ]);

    try {
      await ZipStorage.extractZipSafely(zipPath, path.join(tmpDir, 'out1'), { maxEntries: 2 });
      expect.fail('Expected ZIP_TOO_MANY_ENTRIES');
    } catch (err) {
      expect(isAppError(err) && err.code === 'ZIP_TOO_MANY_ENTRIES').toBe(true);
    }

    try {
      await ZipStorage.extractZipSafely(zipPath, path.join(tmpDir, 'out2'), {
        maxUncompressedSizeBytes: 800,
      });
      expect.fail('Expected ZIP_BOMB_DETECTED');
    } catch (err) {
      expect(
        isAppError(err) &&
          err.category === ErrorCategory.SECURITY &&
          err.code === 'ZIP_BOMB_DETECTED',
      ).toBe(true);
    }
  });

  it('safely round-trips a valid directory archive', async () => {
    tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'bkp-zip-'));
    const srcDir = path.join(tmpDir, 'src');
    const outDir = path.join(tmpDir, 'out');
    const zipPath = path.join(tmpDir, 'valid.zip');
    await fsp.mkdir(path.join(srcDir, 'nested'), { recursive: true });
    await fsp.writeFile(path.join(srcDir, 'metadata.json'), '{"ok":true}');
    await fsp.writeFile(path.join(srcDir, 'nested/data.json'), '[]');

    const created = await ZipStorage.createZip(srcDir, zipPath);
    expect(created.sizeBytes).toBeGreaterThan(0);

    const extracted = await ZipStorage.extractZipSafely(zipPath, outDir);
    expect(extracted.extractedFiles.sort()).toEqual(['metadata.json', 'nested/data.json']);
  });

  it('catches a forged deflate zip header lying about uncompressedSize and cleans up destination', async () => {
    const zlib = await import('node:zlib');
    tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'bkp-zip-'));
    const zipPath = path.join(tmpDir, 'forged.zip');
    const outDir = path.join(tmpDir, 'out-forged');

    // Deflate-compress 2048 bytes of payload, then forge header uncompressedSize = 0
    const nameBuf = Buffer.from('data.json', 'utf-8');
    const rawPayload = Buffer.from('x'.repeat(2048), 'utf-8');
    const compressed = zlib.deflateRawSync(rawPayload);

    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt16LE(0, 6);
    lfh.writeUInt16LE(8, 8); // deflate
    lfh.writeUInt32LE(0, 14);
    lfh.writeUInt32LE(compressed.length, 18);
    lfh.writeUInt32LE(0, 22); // forged uncompressedSize
    lfh.writeUInt16LE(nameBuf.length, 26);

    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4);
    cdh.writeUInt16LE(20, 6);
    cdh.writeUInt16LE(0, 8);
    cdh.writeUInt16LE(8, 10); // deflate
    cdh.writeUInt32LE(0, 16);
    cdh.writeUInt32LE(compressed.length, 20);
    cdh.writeUInt32LE(0, 24); // forged uncompressedSize
    cdh.writeUInt16LE(nameBuf.length, 28);

    const cdOffset = lfh.length + nameBuf.length + compressed.length;
    const cdSize = cdh.length + nameBuf.length;

    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(1, 8);
    eocd.writeUInt16LE(1, 10);
    eocd.writeUInt32LE(cdSize, 12);
    eocd.writeUInt32LE(cdOffset, 16);

    await fsp.writeFile(zipPath, Buffer.concat([lfh, nameBuf, compressed, cdh, nameBuf, eocd]));

    try {
      await ZipStorage.extractZipSafely(zipPath, outDir, {
        maxUncompressedSizeBytes: 512,
      });
      expect.fail('Expected ZIP_BOMB_DETECTED');
    } catch (err) {
      expect(
        isAppError(err) &&
          err.category === ErrorCategory.SECURITY &&
          err.code === 'ZIP_BOMB_DETECTED',
      ).toBe(true);
    }

    const exists = await fsp
      .access(outDir)
      .then(() => true)
      .catch(() => false);
    expect(exists).toBe(false);
  });
});
