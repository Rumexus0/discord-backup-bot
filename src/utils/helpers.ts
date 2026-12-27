import { randomBytes } from 'node:crypto';
import {
  DISCORD_API_BASE_DELAY_MS,
  DISCORD_API_RETRY_MAX,
  SAFE_ID_REGEX,
  SNOWFLAKE_REGEX,
} from '../config/constants.js';
import { AppError, ErrorCategory, classifyError } from './errors.js';

export function generateBackupId(): string {
  const now = new Date();
  const stamp = now
    .toISOString()
    .replace(/[-:T.]/g, '')
    .slice(0, 14);
  const rand = randomBytes(4).toString('hex');
  return `bkp_${stamp}_${rand}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return '0 B';
  }
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return unitIndex === 0 ? `${value} ${units[unitIndex]}` : `${value.toFixed(2)} ${units[unitIndex]}`;
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) {
    return '0ms';
  }
  if (ms < 1000) {
    return `${Math.round(ms)}ms`;
  }
  const seconds = ms / 1000;
  if (seconds < 60) {
    return `${seconds.toFixed(1)}s`;
  }
  const minutes = Math.floor(seconds / 60);
  const remSeconds = Math.round(seconds % 60);
  return `${minutes}m ${remSeconds}s`;
}

export function sanitizeId(input: string, label: string): string {
  const trimmed = input.trim();
  if (!SAFE_ID_REGEX.test(trimmed)) {
    throw new AppError(
      ErrorCategory.SECURITY,
      'INVALID_IDENTIFIER',
      `Invalid ${label}: contains disallowed characters`,
      { details: { label } },
    );
  }
  return trimmed;
}

export function sanitizeSnowflake(input: string, label: string): string {
  const trimmed = input.trim();
  if (!SNOWFLAKE_REGEX.test(trimmed)) {
    throw new AppError(
      ErrorCategory.VALIDATION,
      'INVALID_SNOWFLAKE',
      `Invalid Discord snowflake for ${label}`,
      { details: { label } },
    );
  }
  return trimmed;
}

export function sanitizeFileName(input: string): string {
  const cleaned = input.replace(/[^A-Za-z0-9._-]/g, '_').replace(/\.{2,}/g, '.');
  const trimmed = cleaned.replace(/^\.+/, '').slice(0, 120);
  return trimmed.length > 0 ? trimmed : 'file';
}

export function chunkArray<T>(items: readonly T[], size: number): T[][] {
  if (size <= 0) {
    return [Array.from(items)];
  }
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, Math.max(0, maxLength - 3))}...`;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function withRetry<T>(
  operation: () => Promise<T>,
  options?: {
    maxRetries?: number;
    baseDelayMs?: number;
    onRetry?: (attempt: number, error: AppError) => void;
  },
): Promise<T> {
  const maxRetries = options?.maxRetries ?? DISCORD_API_RETRY_MAX;
  const baseDelayMs = options?.baseDelayMs ?? DISCORD_API_BASE_DELAY_MS;

  let lastError: AppError | undefined;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      return await operation();
    } catch (err) {
      const appErr = classifyError(err);
      lastError = appErr;
      if (!appErr.retryable || attempt >= maxRetries) {
        throw appErr;
      }
      options?.onRetry?.(attempt + 1, appErr);
      const retryAfterMs =
        typeof appErr.details?.retryAfterMs === 'number' &&
        Number.isFinite(appErr.details.retryAfterMs)
          ? appErr.details.retryAfterMs
          : undefined;
      const delay =
        retryAfterMs !== undefined
          ? Math.min(30_000, Math.max(0, retryAfterMs))
          : baseDelayMs * 2 ** attempt;
      await sleep(delay);
    }
  }
  throw lastError ?? new AppError(ErrorCategory.UNKNOWN, 'RETRY_EXHAUSTED', 'Retry exhausted');
}

export async function runWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array<R>(items.length);
  const limit = Math.max(1, Math.min(concurrency, items.length || 1));
  let nextIndex = 0;

  async function runWorker(): Promise<void> {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      results[current] = await worker(items[current] as T, current);
    }
  }

  await Promise.all(Array.from({ length: limit }, () => runWorker()));
  return results;
}

export function redactToken(text: string, token?: string): string {
  if (!token || token.length < 8) {
    return text;
  }
  return text.split(token).join('[REDACTED_TOKEN]');
}
