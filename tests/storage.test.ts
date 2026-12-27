import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { FileManager } from '../src/storage/FileManager.js';
import { JsonStorage } from '../src/storage/JsonStorage.js';
import { ErrorCategory, isAppError } from '../src/utils/errors.js';

describe('Storage (FileManager & JsonStorage)', () => {
  let tmpDir: string | undefined;

  afterEach(async () => {
    if (tmpDir) {
      await fs.rm(tmpDir, { recursive: true, force: true });
      tmpDir = undefined;
    }
  });

  it('blocks path traversal and null bytes in FileManager.resolveSafePath', () => {
    const base = path.resolve('/tmp/safe-root');
    expect(() => FileManager.resolveSafePath(base, '../escape.json')).toThrow();
    expect(() => FileManager.resolveSafePath(base, 'sub/../../escape.json')).toThrow();
    expect(() => FileManager.resolveSafePath(base, 'bad\0name.json')).toThrow();
    expect(FileManager.resolveSafePath(base, 'nested/data.json')).toContain('data.json');
  });

  it('writes and validates JSON with Zod schema and rejects bad data', async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bkp-json-'));
    const schema = z.object({ count: z.number().int().min(0) });

    await JsonStorage.writeJson(tmpDir, 'ok.json', { count: 42 });
    const loaded = await JsonStorage.readJson(tmpDir, 'ok.json', schema);
    expect(loaded.count).toBe(42);

    await fs.writeFile(path.join(tmpDir, 'bad-schema.json'), '{"count":"nope"}', 'utf-8');
    try {
      await JsonStorage.readJson(tmpDir, 'bad-schema.json', schema);
      expect.fail('Expected schema error');
    } catch (err) {
      expect(isAppError(err) && err.category === ErrorCategory.VALIDATION).toBe(true);
    }

    await fs.writeFile(path.join(tmpDir, 'bad-syntax.json'), '{broken', 'utf-8');
    try {
      await JsonStorage.readJson(tmpDir, 'bad-syntax.json', schema);
      expect.fail('Expected syntax error');
    } catch (err) {
      expect(isAppError(err) && err.category === ErrorCategory.JSON_PARSE).toBe(true);
    }
  });
});
