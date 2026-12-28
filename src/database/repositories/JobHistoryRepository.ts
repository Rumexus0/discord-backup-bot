import type { JobHistoryRecord } from '../../types/database.js';
import type { JsonDatabaseStore } from '../client.js';

export class JobHistoryRepository {
  constructor(private readonly db: JsonDatabaseStore) {}

  public start(input: {
    guildId: string;
    backupId?: string | null;
    jobType: JobHistoryRecord['jobType'];
    startedBy: string;
    details?: string | null;
  }): number {
    const id = this.db.data.nextJobId;
    this.db.data.nextJobId += 1;
    this.db.data.jobHistory.push({
      id,
      guildId: input.guildId,
      backupId: input.backupId ?? null,
      jobType: input.jobType,
      status: 'in_progress',
      startedBy: input.startedBy,
      startedAt: new Date().toISOString(),
      completedAt: null,
      durationMs: null,
      details: input.details ?? null,
      errorMessage: null,
    });
    this.db.save();
    return id;
  }

  public finish(
    id: number,
    input: {
      status: Exclude<JobHistoryRecord['status'], 'in_progress'>;
      backupId?: string | null;
      durationMs: number;
      details?: string | null;
      errorMessage?: string | null;
    },
  ): void {
    const job = this.db.data.jobHistory.find((j) => j.id === id);
    if (!job) {
      return;
    }
    job.status = input.status;
    if (input.backupId !== undefined && input.backupId !== null) {
      job.backupId = input.backupId;
    }
    job.completedAt = new Date().toISOString();
    job.durationMs = input.durationMs;
    if (input.details !== undefined && input.details !== null) {
      job.details = input.details;
    }
    job.errorMessage = input.errorMessage ?? null;
    this.db.save();
  }

  public listByGuild(guildId: string, limit = 50): JobHistoryRecord[] {
    return this.db.data.jobHistory
      .filter((j) => j.guildId === guildId)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .slice(0, limit)
      .map((j) => structuredClone(j));
  }
}
