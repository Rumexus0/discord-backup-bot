import { describe, expect, it } from 'vitest';
import { buildBackupCommand } from '../src/commands/backup/index.js';
import { I18nService } from '../src/services/I18nService.js';
import { classifyError, ErrorCategory } from '../src/utils/errors.js';
import { withRetry } from '../src/utils/helpers.js';

describe('Error Handling & Command Builder', () => {
  it('classifies common errors accurately', () => {
    expect(classifyError({ status: 429, message: 'Too Many Requests' }).category).toBe(
      ErrorCategory.RATE_LIMIT,
    );
    expect(classifyError({ code: 50013, message: 'Missing Permissions' }).category).toBe(
      ErrorCategory.PERMISSION,
    );
    expect(classifyError({ code: 'ENOENT', message: 'no such file' }).category).toBe(
      ErrorCategory.FILESYSTEM,
    );
    expect(classifyError({ code: 'SQLITE_BUSY', message: 'database is locked' }).category).toBe(
      ErrorCategory.DATABASE,
    );
    expect(classifyError(new SyntaxError('Unexpected token in JSON')).category).toBe(
      ErrorCategory.JSON_PARSE,
    );
    const rateErr = classifyError({
      status: 429,
      message: 'Rate limited',
      retry_after: 1.5,
    });
    expect(rateErr.details?.retryAfterMs).toBe(1500);
  });

  it('respects retryAfterMs on 429 errors in withRetry', async () => {
    let attempts = 0;
    const start = Date.now();
    const result = await withRetry(
      async () => {
        attempts += 1;
        if (attempts < 2) {
          throw { status: 429, message: 'Rate limited', retry_after: 0.05 };
        }
        return 'ok';
      },
      { maxRetries: 2, baseDelayMs: 5000 },
    );
    const elapsed = Date.now() - start;
    expect(result).toBe('ok');
    expect(attempts).toBe(2);
    expect(elapsed).toBeLessThan(1000);
  });

  it('retries retryable errors and succeeds', async () => {
    let attempts = 0;
    const result = await withRetry(
      async () => {
        attempts += 1;
        if (attempts < 2) {
          throw { status: 429, message: 'Rate limited' };
        }
        return 'ok';
      },
      { maxRetries: 2, baseDelayMs: 5 },
    );
    expect(result).toBe('ok');
    expect(attempts).toBe(2);
  });

  it('builds /backup slash command with all 11 required subcommands', () => {
    const i18n = new I18nService('en');
    const json = buildBackupCommand(i18n).toJSON();
    expect(json.name).toBe('backup');
    const names = (json.options ?? []).map((o) => o.name).sort();
    expect(names).toEqual([
      'compare',
      'create',
      'delete',
      'export',
      'help',
      'import',
      'info',
      'list',
      'restore',
      'settings',
      'transfer',
    ]);
  });
});
