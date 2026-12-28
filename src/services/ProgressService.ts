import type { BackupCategory, SupportedLanguage } from '../config/constants.js';
import { EMOJI } from '../utils/ui.js';
import type { I18nService } from './I18nService.js';

export type StepStatus = 'pending' | 'in_progress' | 'completed' | 'failed' | 'skipped';

export interface ProgressStep {
  key: BackupCategory;
  status: StepStatus;
  detail?: string;
}

export class ProgressService {
  private readonly steps: Map<BackupCategory, ProgressStep>;
  private readonly order: BackupCategory[];
  private lastEmitAt = 0;

  constructor(
    categories: readonly BackupCategory[],
    private readonly onUpdate?: (snapshot: ProgressSnapshot) => Promise<void> | void,
    private readonly minIntervalMs = 1200,
  ) {
    this.order = [...categories];
    this.steps = new Map(
      categories.map((cat) => [cat, { key: cat, status: 'pending' as StepStatus }]),
    );
  }

  public async update(
    category: BackupCategory,
    status: StepStatus,
    detail?: string,
    forceEmit = false,
  ): Promise<void> {
    this.steps.set(category, { key: category, status, detail });
    if (!this.onUpdate) {
      return;
    }
    const now = Date.now();
    if (
      forceEmit ||
      status === 'completed' ||
      status === 'failed' ||
      now - this.lastEmitAt >= this.minIntervalMs
    ) {
      this.lastEmitAt = now;
      await this.onUpdate(this.getSnapshot());
    }
  }

  public getSnapshot(): ProgressSnapshot {
    const items = this.order.map((key) => this.steps.get(key)!);
    const doneCount = items.filter(
      (i) => i.status === 'completed' || i.status === 'failed' || i.status === 'skipped',
    ).length;
    const total = items.length;
    const percent = total === 0 ? 100 : Math.round((doneCount / total) * 100);
    return { items, doneCount, total, percent };
  }

  public formatForEmbed(i18n: I18nService, lang: SupportedLanguage): string {
    const snap = this.getSnapshot();
    const lines = snap.items.map((item) => {
      const icon =
        item.status === 'completed'
          ? EMOJI.ok
          : item.status === 'in_progress'
            ? EMOJI.load
            : item.status === 'failed'
              ? EMOJI.err
              : item.status === 'skipped'
                ? EMOJI.warn
                : '▫️';
      const label = i18n.t(lang, `categories.${item.key}`);
      const statusText = i18n.t(
        lang,
        `common.${item.status === 'in_progress' ? 'inProgress' : item.status}`,
      );
      return `${icon} **${label}** — ${statusText}${item.detail ? ` \`${item.detail}\`` : ''}`;
    });
    const filled = Math.round((snap.percent / 100) * 10);
    const bar = `${'▰'.repeat(filled)}${'▱'.repeat(10 - filled)}`;
    lines.push(`\n${bar} **${snap.percent}%** \`(${snap.doneCount}/${snap.total})\``);
    return lines.join('\n');
  }
}

export interface ProgressSnapshot {
  items: ProgressStep[];
  doneCount: number;
  total: number;
  percent: number;
}
