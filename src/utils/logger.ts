import fs from 'node:fs';
import path from 'node:path';
import pino, { type Logger } from 'pino';

export function createLogger(options?: {
  level?: 'debug' | 'info' | 'warn' | 'error';
  logDir?: string;
  tokenToRedact?: string;
}): Logger {
  const level = options?.level ?? 'info';
  const streams: pino.StreamEntry[] = [{ stream: process.stdout, level }];

  if (options?.logDir) {
    fs.mkdirSync(options.logDir, { recursive: true });
    const filePath = path.join(options.logDir, 'bot.log');
    streams.push({
      stream: pino.destination({ dest: filePath, sync: false }),
      level,
    });
  }

  return pino(
    {
      level,
      redact: {
        paths: ['token', 'discordToken', 'DISCORD_TOKEN', '*.token', '*.authorization'],
        censor: '[REDACTED]',
      },
      timestamp: pino.stdTimeFunctions.isoTime,
      base: { app: 'discord-backup-bot' },
    },
    pino.multistream(streams),
  );
}
