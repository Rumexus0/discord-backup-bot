declare module 'archiver' {
  import type { Readable, Writable } from 'node:stream';

  export interface ZipArchiveOptions {
    zlib?: { level?: number };
    comment?: string;
    forceLocalTime?: boolean;
    forceZip64?: boolean;
    store?: boolean;
  }

  export interface ArchiveEntryData {
    name: string;
    date?: Date | string;
    mode?: number;
    prefix?: string;
  }

  export class ZipArchive {
    constructor(options?: ZipArchiveOptions);
    pipe<T extends Writable>(destination: T): T;
    file(filename: string, data: ArchiveEntryData): this;
    append(source: string | Buffer | Readable, data: ArchiveEntryData): this;
    finalize(): Promise<void>;
    on(event: 'warning' | 'error', listener: (err: Error & { code?: string }) => void): this;
    on(event: string, listener: (...args: unknown[]) => void): this;
  }
}
