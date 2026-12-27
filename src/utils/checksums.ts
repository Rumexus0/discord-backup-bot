import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';

export function sha256Buffer(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex');
}

export async function sha256File(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

export function computeManifestChecksum(
  files: ReadonlyArray<{ path: string; sizeBytes: number; sha256: string }>,
): string {
  const canonical = [...files]
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((f) => `${f.path}:${f.sizeBytes}:${f.sha256}`)
    .join('\n');
  return sha256Buffer(canonical);
}
