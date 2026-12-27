export enum ErrorCategory {
  DISCORD_API = 'DISCORD_API',
  PERMISSION = 'PERMISSION',
  FILESYSTEM = 'FILESYSTEM',
  DATABASE = 'DATABASE',
  JSON_PARSE = 'JSON_PARSE',
  VALIDATION = 'VALIDATION',
  RESTORE = 'RESTORE',
  RATE_LIMIT = 'RATE_LIMIT',
  TIMEOUT = 'TIMEOUT',
  SECURITY = 'SECURITY',
  CONCURRENCY = 'CONCURRENCY',
  UNKNOWN = 'UNKNOWN',
}

export class AppError extends Error {
  public readonly category: ErrorCategory;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;
  public readonly cause?: unknown;
  public readonly retryable: boolean;

  constructor(
    category: ErrorCategory,
    code: string,
    message: string,
    options?: {
      details?: Record<string, unknown>;
      cause?: unknown;
      retryable?: boolean;
    },
  ) {
    super(message);
    this.name = 'AppError';
    this.category = category;
    this.code = code;
    this.details = options?.details;
    this.cause = options?.cause;
    this.retryable = options?.retryable ?? false;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

export function isAppError(err: unknown): err is AppError {
  return err instanceof AppError;
}

export function classifyError(err: unknown): AppError {
  if (isAppError(err)) {
    return err;
  }

  if (err && typeof err === 'object') {
    const maybeErr = err as {
      name?: string;
      message?: string;
      code?: string | number;
      status?: number;
      retry_after?: number;
      retryAfter?: number;
      data?: { retry_after?: number };
    };
    const msg = typeof maybeErr.message === 'string' ? maybeErr.message : String(err);

    if (maybeErr.status === 429 || maybeErr.code === 429 || /rate.?limit/i.test(msg)) {
      const retryAfterSec =
        typeof maybeErr.retry_after === 'number'
          ? maybeErr.retry_after
          : typeof maybeErr.data?.retry_after === 'number'
            ? maybeErr.data.retry_after
            : undefined;
      const retryAfterMs =
        typeof maybeErr.retryAfter === 'number'
          ? maybeErr.retryAfter
          : retryAfterSec !== undefined
            ? Math.ceil(retryAfterSec * 1000)
            : undefined;
      return new AppError(ErrorCategory.RATE_LIMIT, 'RATE_LIMITED', msg, {
        cause: err,
        retryable: true,
        ...(retryAfterMs !== undefined && Number.isFinite(retryAfterMs)
          ? { details: { retryAfterMs } }
          : {}),
      });
    }

    if (
      maybeErr.code === 50013 ||
      maybeErr.code === 50001 ||
      maybeErr.status === 403 ||
      /missing (permissions|access)/i.test(msg)
    ) {
      return new AppError(ErrorCategory.PERMISSION, 'MISSING_PERMISSION', msg, {
        cause: err,
        retryable: false,
      });
    }

    if (maybeErr.code === 'ENOENT' || maybeErr.code === 'EACCES' || maybeErr.code === 'EPERM') {
      return new AppError(ErrorCategory.FILESYSTEM, String(maybeErr.code), msg, {
        cause: err,
        retryable: false,
      });
    }

    if (
      typeof maybeErr.code === 'string' &&
      maybeErr.code.startsWith('SQLITE_')
    ) {
      return new AppError(ErrorCategory.DATABASE, maybeErr.code, msg, {
        cause: err,
        retryable: maybeErr.code === 'SQLITE_BUSY',
      });
    }

    if (err instanceof SyntaxError && /JSON/i.test(msg)) {
      return new AppError(ErrorCategory.JSON_PARSE, 'INVALID_JSON', msg, {
        cause: err,
        retryable: false,
      });
    }

    if (maybeErr.name === 'AbortError' || /timeout|timed out/i.test(msg)) {
      return new AppError(ErrorCategory.TIMEOUT, 'OPERATION_TIMEOUT', msg, {
        cause: err,
        retryable: true,
      });
    }

    if (typeof maybeErr.status === 'number' && maybeErr.status >= 400) {
      return new AppError(
        ErrorCategory.DISCORD_API,
        `DISCORD_HTTP_${maybeErr.status}`,
        msg,
        {
          cause: err,
          retryable: maybeErr.status >= 500,
        },
      );
    }

    return new AppError(ErrorCategory.UNKNOWN, 'UNKNOWN_ERROR', msg, { cause: err });
  }

  return new AppError(ErrorCategory.UNKNOWN, 'UNKNOWN_ERROR', String(err), { cause: err });
}
