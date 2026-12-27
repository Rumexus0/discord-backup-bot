import type { Logger } from 'pino';
import type { AuditLogRepository } from '../database/repositories/AuditLogRepository.js';

export class LoggingService {
  constructor(
    public readonly logger: Logger,
    private readonly auditRepo?: AuditLogRepository,
  ) {}

  public info(message: string, context?: Record<string, unknown>): void {
    this.logger.info(context ?? {}, message);
  }

  public warn(message: string, context?: Record<string, unknown>): void {
    this.logger.warn(context ?? {}, message);
  }

  public error(message: string, context?: Record<string, unknown>): void {
    this.logger.error(context ?? {}, message);
  }

  public debug(message: string, context?: Record<string, unknown>): void {
    this.logger.debug(context ?? {}, message);
  }

  public audit(entry: {
    guildId: string;
    userId: string;
    action: string;
    targetId?: string | null;
    status: 'success' | 'failure' | 'denied';
    details?: Record<string, unknown> | string | null;
  }): void {
    const serializedDetails =
      entry.details === undefined || entry.details === null
        ? null
        : typeof entry.details === 'string'
          ? entry.details
          : JSON.stringify(entry.details);

    this.logger.info(
      {
        audit: true,
        guildId: entry.guildId,
        userId: entry.userId,
        action: entry.action,
        targetId: entry.targetId ?? null,
        status: entry.status,
      },
      `AUDIT ${entry.action} (${entry.status})`,
    );

    this.auditRepo?.log({
      guildId: entry.guildId,
      userId: entry.userId,
      action: entry.action,
      targetId: entry.targetId ?? null,
      status: entry.status,
      details: serializedDetails,
    });
  }
}
