import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { computeManifestChecksum, sha256Buffer, sha256File } from '../src/utils/checksums.js';

describe('Checksums', () => {
  let tmpDir: string | undefined;

  afterEach(async () => {
    if (tmpDir) {
      await fs.rm(tmpDir, { recursive: true, force: true });
      tmpDir = undefined;
    }
  });

  it('computes consistent SHA-256 for buffers and files', async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bkp-chk-'));
    const filePath = path.join(tmpDir, 'sample.json');
    const content = '{"hello":"world"}';
    await fs.writeFile(filePath, content, 'utf-8');

    const bufHash = sha256Buffer(content);
    const fileHash = await sha256File(filePath);
    expect(fileHash).toBe(bufHash);
    expect(fileHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('produces order-independent manifest checksum and detects tampering', () => {
    const a = { path: 'roles.json', sizeBytes: 10, sha256: sha256Buffer('a') };
    const b = { path: 'channels.json', sizeBytes: 20, sha256: sha256Buffer('b') };

    expect(computeManifestChecksum([a, b])).toBe(computeManifestChecksum([b, a]));
    expect(computeManifestChecksum([{ ...a, sizeBytes: 11 }, b])).not.toBe(
      computeManifestChecksum([a, b]),
    );
  });
});
