import fs from 'node:fs';
import path from 'node:path';
import { Writable } from 'node:stream';
import pino, { type Logger } from 'pino';

const RESET = '\x1b[0m';
const DIM = '\x1b[2m';
const GREEN = '\x1b[32m';
const CYAN = '\x1b[36m';
const YELLOW = '\x1b[33m';
const RED = '\x1b[31m';
const GRAY = '\x1b[90m';

interface LogEntry {
  level?: number;
  time?: string;
  msg?: string;
  tag?: string;
  guildCount?: number;
  backupId?: string;
  sizeBytes?: number;
  durationMs?: number;
  status?: string;
  action?: string;
  error?: string;
  audit?: boolean;
}

function formatTime(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  return d.toLocaleTimeString('tr-TR', { hour12: false });
}

function formatBytesShort(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function createPrettyConsoleStream(): Writable {
  return new Writable({
    write(chunk, _encoding, callback) {
      try {
        const entry = JSON.parse(chunk.toString('utf-8')) as LogEntry;
        const level = entry.level ?? 30;
        const time = `${GRAY}${formatTime(entry.time)}${RESET}`;

        // Hide noisy internal startup/scheduler ticks in console (still saved in bot.log)
        if (entry.msg === 'BackupScheduler started' || entry.audit) {
          callback();
          return;
        }

        let badge = `${CYAN}INFO ${RESET}`;
        if (level >= 50) badge = `${RED}HATA ${RESET}`;
        else if (level >= 40) badge = `${YELLOW}UYARI${RESET}`;
        else if (entry.msg?.includes('created successfully') || entry.msg?.includes('is ready')) {
          badge = `${GREEN}HAZIR${RESET}`;
        }

        const parts: string[] = [];
        if (entry.msg === 'Discord Backup Bot is ready') {
          parts.push(`Bot aktif`, `${entry.tag ?? ''}`, `${entry.guildCount ?? 0} sunucu`);
        } else if (entry.msg === 'Backup created successfully') {
          parts.push(
            `Yedek alindi`,
            entry.backupId ?? '',
            typeof entry.sizeBytes === 'number' ? formatBytesShort(entry.sizeBytes) : '',
            typeof entry.durationMs === 'number' ? `${(entry.durationMs / 1000).toFixed(1)}s` : '',
          );
        } else {
          parts.push(entry.msg ?? '');
          if (entry.backupId) parts.push(entry.backupId);
          if (entry.error) parts.push(`${RED}${entry.error}${RESET}`);
        }

        const line = parts.filter(Boolean).join(` ${DIM}•${RESET} `);
        process.stdout.write(`${time}  ${badge}  ${line}\n`);
      } catch {
        process.stdout.write(chunk);
      }
      callback();
    },
  });
}

export function createLogger(options?: {
  level?: 'debug' | 'info' | 'warn' | 'error';
  logDir?: string;
  tokenToRedact?: string;
}): Logger {
  const level = options?.level ?? 'info';
  const streams: pino.StreamEntry[] = [{ stream: createPrettyConsoleStream(), level }];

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
