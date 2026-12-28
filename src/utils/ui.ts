import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ContainerBuilder,
  MessageFlags,
  SeparatorBuilder,
  SeparatorSpacingSize,
  TextDisplayBuilder,
  type InteractionEditReplyOptions,
} from 'discord.js';
import { EMBED_COLORS } from '../config/constants.js';

export type EmojiKey =
  | 'ok'
  | 'warn'
  | 'err'
  | 'load'
  | 'shield'
  | 'save'
  | 'restore'
  | 'trash'
  | 'zip'
  | 'diff'
  | 'gear'
  | 'info';

const FALLBACK_EMOJI: Record<EmojiKey, string> = {
  ok: '✅',
  warn: '⚠️',
  err: '❌',
  load: '🔄',
  shield: '🛡️',
  save: '💾',
  restore: '♻️',
  trash: '🗑️',
  zip: '📦',
  diff: '🔀',
  gear: '⚙️',
  info: 'ℹ️',
};

function loadEmojiMap(): Record<EmojiKey, string> {
  try {
    const filePath = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      '..',
      'config',
      'emojis.json',
    );
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Record<string, string>;
    return {
      ok: raw.bkp_ok ?? FALLBACK_EMOJI.ok,
      warn: raw.bkp_warn ?? FALLBACK_EMOJI.warn,
      err: raw.bkp_err ?? FALLBACK_EMOJI.err,
      load: raw.bkp_load ?? FALLBACK_EMOJI.load,
      shield: raw.bkp_shield ?? FALLBACK_EMOJI.shield,
      save: raw.bkp_save ?? FALLBACK_EMOJI.save,
      restore: raw.bkp_restore ?? FALLBACK_EMOJI.restore,
      trash: raw.bkp_trash ?? FALLBACK_EMOJI.trash,
      zip: raw.bkp_zip ?? FALLBACK_EMOJI.zip,
      diff: raw.bkp_diff ?? FALLBACK_EMOJI.diff,
      gear: raw.bkp_gear ?? FALLBACK_EMOJI.gear,
      info: raw.bkp_info ?? FALLBACK_EMOJI.info,
    };
  } catch {
    return { ...FALLBACK_EMOJI };
  }
}

export const EMOJI: Record<EmojiKey, string> = loadEmojiMap();

export function getEmoji(key: EmojiKey): string {
  return EMOJI[key];
}

export interface V2CardSection {
  heading?: string;
  body: string;
}

export interface V2CardOptions {
  accentColor: number;
  title: string;
  subtitle?: string;
  sections?: V2CardSection[];
  footer?: string;
  actionRow?: ActionRowBuilder<ButtonBuilder>;
}

export function buildV2Card(opts: V2CardOptions): ContainerBuilder {
  const container = new ContainerBuilder().setAccentColor(opts.accentColor);

  const headerParts = [`## ${opts.title}`];
  if (opts.subtitle) {
    headerParts.push(opts.subtitle);
  }
  container.addTextDisplayComponents(new TextDisplayBuilder().setContent(headerParts.join('\n')));

  if (opts.sections && opts.sections.length > 0) {
    for (const sec of opts.sections) {
      if (!sec.body.trim()) continue;
      container.addSeparatorComponents(
        new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small),
      );
      const text = sec.heading ? `### ${sec.heading}\n${sec.body}` : sec.body;
      container.addTextDisplayComponents(
        new TextDisplayBuilder().setContent(text.slice(0, 3900)),
      );
    }
  }

  if (opts.footer) {
    container.addSeparatorComponents(
      new SeparatorBuilder().setDivider(false).setSpacing(SeparatorSpacingSize.Small),
    );
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# ${opts.footer}`));
  }

  if (opts.actionRow) {
    container.addSeparatorComponents(
      new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small),
    );
    container.addActionRowComponents(opts.actionRow);
  }

  return container;
}

export function v2Reply(
  container: ContainerBuilder,
  extra?: Partial<InteractionEditReplyOptions>,
): InteractionEditReplyOptions {
  return {
    content: null,
    embeds: [],
    components: [container],
    flags: MessageFlags.IsComponentsV2,
    ...extra,
  };
}

export function buildNoticeCard(
  kind: 'success' | 'warning' | 'error' | 'info',
  title: string,
  description: string,
): ContainerBuilder {
  const color =
    kind === 'success'
      ? EMBED_COLORS.SUCCESS
      : kind === 'warning'
        ? EMBED_COLORS.WARNING
        : kind === 'error'
          ? EMBED_COLORS.ERROR
          : EMBED_COLORS.INFO;
  const icon =
    kind === 'success'
      ? EMOJI.ok
      : kind === 'warning'
        ? EMOJI.warn
        : kind === 'error'
          ? EMOJI.err
          : EMOJI.info;

  return buildV2Card({
    accentColor: color,
    title: `${icon} ${title}`,
    subtitle: description,
  });
}

export function formatUtcNow(): string {
  return `${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}
