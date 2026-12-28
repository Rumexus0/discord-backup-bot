import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  MessageFlags,
  type ContainerBuilder,
  type GuildMember,
  type Message,
} from 'discord.js';
import {
  BACKUP_CATEGORIES,
  CONFIRMATION_TIMEOUT_MS,
  EMBED_COLORS,
  SNOWFLAKE_REGEX,
  type BackupCategory,
  type BackupType,
  type RestoreMode,
  type ScheduleFrequency,
  type SupportedLanguage,
} from '../config/constants.js';
import type { BackupAction } from '../services/PermissionService.js';
import { ProgressService } from '../services/ProgressService.js';
import { ValidationService } from '../services/ValidationService.js';
import type { RestoreDiffItem } from '../types/restore.js';
import { formatBytes, formatDuration } from '../utils/helpers.js';
import { buildNoticeCard, buildV2Card, EMOJI, formatUtcNow, type V2CardSection } from '../utils/ui.js';
import { buildHelpCard } from './backup/help.js';
import type { CommandContext } from './types.js';

export const PREFIX = '.';
const DISCORD_ATTACHMENT_LIMIT_BYTES = 24 * 1024 * 1024;

function v2Msg(container: ContainerBuilder, files?: AttachmentBuilder[]) {
  return {
    components: [container],
    flags: MessageFlags.IsComponentsV2 as MessageFlags.IsComponentsV2,
    ...(files ? { files } : {}),
  };
}

function parseType(raw?: string): BackupType | undefined {
  if (!raw) return undefined;
  const v = raw.toLowerCase();
  if (v === 'tam' || v === 'full') return 'full';
  if (v === 'yapi' || v === 'yapı' || v === 'structure') return 'structure';
  if (v === 'ozel' || v === 'özel' || v === 'custom') return 'custom';
  return undefined;
}

function parseMode(raw?: string): RestoreMode | undefined {
  if (!raw) return undefined;
  const v = raw.toLowerCase();
  if (v === 'birlestir' || v === 'birleştir' || v === 'merge') return 'merge';
  if (v === 'tam' || v === 'full') return 'full';
  if (v === 'secici' || v === 'seçici' || v === 'selective') return 'selective';
  return undefined;
}

function parseFrequency(raw?: string): ScheduleFrequency | undefined {
  if (!raw) return undefined;
  const v = raw.toLowerCase();
  if (v === 'saatlik' || v === 'hourly') return 'hourly';
  if (v === 'gunluk' || v === 'günlük' || v === 'daily') return 'daily';
  if (v === 'haftalik' || v === 'haftalık' || v === 'weekly') return 'weekly';
  if (v === 'ozel' || v === 'özel' || v === 'custom') return 'custom';
  return undefined;
}

function normalizeSubcommand(raw: string): BackupAction | null {
  const s = raw.toLowerCase();
  if (s === 'olustur' || s === 'oluştur' || s === 'create') return 'create';
  if (s === 'liste' || s === 'list') return 'list';
  if (s === 'bilgi' || s === 'info') return 'info';
  if (s === 'yukle' || s === 'yükle' || s === 'restore') return 'restore';
  if (s === 'aktar' || s === 'transfer') return 'transfer';
  if (s === 'sil' || s === 'delete') return 'delete';
  if (s === 'disa_aktar' || s === 'disaaktar' || s === 'export') return 'export';
  if (s === 'karsilastir' || s === 'karşılaştır' || s === 'compare') return 'compare';
  if (s === 'ayarlar' || s === 'settings') return 'settings';
  if (s === 'yardim' || s === 'yardım' || s === 'help') return 'help';
  return null;
}

async function askMessageConfirmation(
  statusMsg: Message,
  userId: string,
  card: { accentColor: number; title: string; subtitle: string; details?: string },
  i18n: CommandContext['i18n'],
  lang: SupportedLanguage,
): Promise<boolean> {
  const confirmId = `pconfirm_${statusMsg.id}`;
  const cancelId = `pcancel_${statusMsg.id}`;

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(confirmId)
      .setLabel(i18n.t(lang, 'common.confirm'))
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId(cancelId)
      .setLabel(i18n.t(lang, 'common.cancel'))
      .setStyle(ButtonStyle.Secondary),
  );

  const container = buildV2Card({
    accentColor: card.accentColor,
    title: card.title,
    subtitle: card.subtitle,
    sections: card.details ? [{ body: card.details }] : undefined,
    actionRow: row,
  });

  await statusMsg.edit(v2Msg(container));

  try {
    const clicked = await statusMsg.awaitMessageComponent({
      componentType: ComponentType.Button,
      time: CONFIRMATION_TIMEOUT_MS,
      filter: (btn) =>
        btn.user.id === userId &&
        (btn.customId === confirmId || btn.customId === cancelId),
    });
    await clicked.deferUpdate();
    return clicked.customId === confirmId;
  } catch {
    await statusMsg.edit(
      v2Msg(
        buildNoticeCard(
          'warning',
          i18n.t(lang, 'common.confirmationTimeout'),
          `${EMOJI.warn} ${i18n.t(lang, 'common.operationCancelled')}`,
        ),
      ),
    );
    return false;
  }
}

export async function handlePrefixMessage(message: Message, ctx: CommandContext): Promise<void> {
  if (message.author.bot || !message.guild || !message.member) return;
  if (!message.content.startsWith(PREFIX)) return;

  const trimmed = message.content.slice(PREFIX.length).trim();
  if (!trimmed) return;

  const args = trimmed.split(/\s+/);
  const root = (args.shift() ?? '').toLowerCase();
  const settings = ctx.settingsRepo.getOrDefault(message.guild.id);
  const lang = settings.language;

  // Standalone .yardim / .help command
  if (root === 'yardim' || root === 'yardım' || root === 'help') {
    await message.reply(v2Msg(buildHelpCard(lang)));
    return;
  }

  // .yedek <subcommand> | .backup <subcommand>
  if (root !== 'yedek' && root !== 'backup') {
    return;
  }

  const rawSub = args.shift();
  if (!rawSub) {
    await message.reply(v2Msg(buildHelpCard(lang)));
    return;
  }

  const subcommand = normalizeSubcommand(rawSub);
  if (!subcommand) {
    await message.reply(
      v2Msg(
        buildNoticeCard(
          'warning',
          lang === 'tr' ? 'Bilinmeyen Komut' : 'Unknown Command',
          lang === 'tr'
            ? `\`${rawSub}\` komutu bulunamadı. Tüm komutlar için \`.yardim\` yaz.`
            : `Command \`${rawSub}\` not found. Type \`.help\` to see all commands.`,
        ),
      ),
    );
    return;
  }

  const actor = ctx.permissions.actorFromMember(message.member as GuildMember);
  if (!ctx.permissions.canExecute(subcommand, actor, settings)) {
    ctx.logger.audit({
      guildId: message.guild.id,
      userId: message.author.id,
      action: `prefix.${subcommand}`,
      status: 'denied',
    });
    const key =
      subcommand === 'restore' ||
      subcommand === 'transfer' ||
      subcommand === 'delete' ||
      subcommand === 'settings'
        ? 'common.unauthorizedAdmin'
        : 'common.unauthorized';
    await message.reply(
      v2Msg(buildNoticeCard('error', ctx.i18n.t(lang, 'common.errors'), ctx.i18n.t(lang, key))),
    );
    return;
  }

  const guild = message.guild;

  try {
    switch (subcommand) {
      case 'help': {
        await message.reply(v2Msg(buildHelpCard(lang)));
        break;
      }

      case 'list': {
        const backups = ctx.backupRepo.listByGuild(guild.id, 20);
        if (backups.length === 0) {
          await message.reply(
            v2Msg(
              buildNoticeCard(
                'info',
                ctx.i18n.t(lang, 'commands.list.title'),
                ctx.i18n.t(lang, 'commands.list.empty'),
              ),
            ),
          );
          return;
        }
        const lines = backups.map((b) => {
          const date = b.createdAt.slice(0, 16).replace('T', ' ');
          const icon = b.status === 'completed' ? EMOJI.ok : b.status === 'partial' ? EMOJI.warn : EMOJI.err;
          return `${icon} **${b.name}** — \`${b.id}\`\n${EMOJI.save} ${ctx.i18n.t(lang, `types.${b.type}`)} · \`${formatBytes(b.sizeBytes)}\` · \`${date} UTC\``;
        });
        await message.reply(
          v2Msg(
            buildV2Card({
              accentColor: EMBED_COLORS.PRIMARY,
              title: `${EMOJI.save} ${ctx.i18n.t(lang, 'commands.list.title')}`,
              subtitle: guild.name,
              sections: [{ body: lines.join('\n\n').slice(0, 3800) }],
              footer: `${ctx.i18n.t(lang, 'commands.list.total', { count: backups.length })} • ${formatUtcNow()}`,
            }),
          ),
        );
        break;
      }

      case 'info': {
        const backupId = args[0];
        if (!backupId) {
          await message.reply(
            v2Msg(buildNoticeCard('warning', ctx.i18n.t(lang, 'commands.info.title'), '`.yedek bilgi <yedek_id>`')),
          );
          return;
        }
        const record = ctx.backupRepo.findByGuildAndId(guild.id, backupId);
        if (!record) {
          await message.reply(
            v2Msg(
              buildNoticeCard(
                'error',
                ctx.i18n.t(lang, 'commands.info.title'),
                ctx.i18n.t(lang, 'common.backupNotFound', { backupId }),
              ),
            ),
          );
          return;
        }
        const validation = await ctx.validator.validateDirectory(record.directoryPath, record);
        const integrityText = validation.valid
          ? `${EMOJI.ok} ${ctx.i18n.t(lang, 'commands.info.integrityValid')}`
          : `${EMOJI.err} ${ctx.i18n.t(lang, 'commands.info.integrityInvalid', { count: validation.errors.length })}`;
        const statusText = ctx.i18n.t(
          lang,
          `common.${record.status === 'in_progress' ? 'inProgress' : record.status}`,
        );
        await message.reply(
          v2Msg(
            buildV2Card({
              accentColor: validation.valid ? EMBED_COLORS.INFO : EMBED_COLORS.WARNING,
              title: `${EMOJI.info} ${ctx.i18n.t(lang, 'commands.info.title')} — ${record.name}`,
              sections: [
                {
                  body: [
                    `${EMOJI.shield} **${ctx.i18n.t(lang, 'common.backupId')}:** \`${record.id}\``,
                    `${EMOJI.save} **${ctx.i18n.t(lang, 'common.type')}:** ${ctx.i18n.t(lang, `types.${record.type}`)} · **${ctx.i18n.t(lang, 'common.status')}:** ${statusText}`,
                    `${EMOJI.zip} **${ctx.i18n.t(lang, 'common.size')}:** \`${formatBytes(record.sizeBytes)}\` · **${ctx.i18n.t(lang, 'common.duration')}:** \`${formatDuration(record.durationMs)}\``,
                    `${EMOJI.info} **${ctx.i18n.t(lang, 'commands.info.integrity')}:** ${integrityText}`,
                  ].join('\n'),
                },
                {
                  heading: ctx.i18n.t(lang, 'common.categories'),
                  body: record.categories.map((c) => `\`${ctx.i18n.t(lang, `categories.${c}`)}\``).join('  '),
                },
              ],
              footer: `${record.createdAt.slice(0, 19).replace('T', ' ')} UTC`,
            }),
          ),
        );
        break;
      }

      case 'create': {
        if (ctx.backupManager.isGuildLocked(guild.id)) {
          await message.reply(
            v2Msg(
              buildNoticeCard(
                'warning',
                ctx.i18n.t(lang, 'commands.create.progressTitle'),
                ctx.i18n.t(lang, 'commands.create.alreadyRunning'),
              ),
            ),
          );
          return;
        }
        const maybeType = parseType(args[0]);
        const name = maybeType ? undefined : args[0];
        const type = maybeType ?? parseType(args[1]) ?? settings.defaultBackupType;
        const rawCategories = maybeType ? args[1] : args[2];
        const { categories, invalid } = ValidationService.resolveCategories(type, rawCategories ?? null);
        if (invalid.length > 0 || categories.length === 0) {
          await message.reply(
            v2Msg(
              buildNoticeCard(
                'error',
                ctx.i18n.t(lang, 'commands.create.progressTitle'),
                ctx.i18n.t(lang, 'commands.create.invalidCategories', {
                  invalid: invalid.join(', ') || 'empty',
                  valid: BACKUP_CATEGORIES.join(', '),
                }),
              ),
            ),
          );
          return;
        }

        const renderProgress = () =>
          buildV2Card({
            accentColor: EMBED_COLORS.INFO,
            title: `${EMOJI.load} ${ctx.i18n.t(lang, 'commands.create.progressTitle')}`,
            subtitle: ctx.i18n.t(lang, 'commands.create.progressDesc', { guildName: guild.name }),
            sections: [{ body: progress.formatForEmbed(ctx.i18n, lang) }],
            footer: formatUtcNow(),
          });

        let statusMsg: Message | undefined;
        const progress = new ProgressService(categories, async () => {
          if (statusMsg) {
            await statusMsg.edit(v2Msg(renderProgress())).catch(() => undefined);
          }
        });
        statusMsg = await message.reply(v2Msg(renderProgress()));

        const result = await ctx.backupManager.createBackup(
          guild,
          { name, type, categories, createdBy: message.author.id, language: lang },
          progress,
        );
        const meta = result.metadata;
        const isPartial = meta.status === 'partial';
        const sections: V2CardSection[] = [
          {
            body: [
              `${EMOJI.shield} **${ctx.i18n.t(lang, 'common.backupId')}:** \`${meta.backupId}\``,
              `${isPartial ? EMOJI.warn : EMOJI.ok} **${ctx.i18n.t(lang, 'common.status')}:** ${ctx.i18n.t(lang, `common.${isPartial ? 'partial' : 'completed'}`)}`,
              `${EMOJI.save} **${ctx.i18n.t(lang, 'common.type')}:** ${ctx.i18n.t(lang, `types.${meta.type}`)}`,
              `${EMOJI.zip} **${ctx.i18n.t(lang, 'common.size')}:** \`${formatBytes(result.manifest.totalSizeBytes)}\` · **${ctx.i18n.t(lang, 'common.duration')}:** \`${formatDuration(meta.durationMs)}\``,
            ].join('\n'),
          },
          {
            heading: ctx.i18n.t(lang, 'common.categories'),
            body: meta.categories.map((c) => `\`${ctx.i18n.t(lang, `categories.${c}`)}\``).join('  '),
          },
        ];
        if (meta.warnings.length > 0) {
          sections.push({
            heading: `${EMOJI.warn} ${ctx.i18n.t(lang, 'common.warnings')} (${meta.warnings.length})`,
            body: meta.warnings.slice(0, 5).map((w) => `• **[${w.category}]** ${w.message}`).join('\n').slice(0, 1024),
          });
        }
        await statusMsg.edit(
          v2Msg(
            buildV2Card({
              accentColor: isPartial ? EMBED_COLORS.WARNING : EMBED_COLORS.SUCCESS,
              title: `${isPartial ? EMOJI.warn : EMOJI.ok} ${ctx.i18n.t(lang, isPartial ? 'commands.create.partialTitle' : 'commands.create.successTitle')}`,
              sections,
              footer: formatUtcNow(),
            }),
          ),
        );
        break;
      }

      case 'restore': {
        const backupId = args[0];
        const mode = parseMode(args[1]) ?? 'merge';
        const rawCategories = args[2];
        if (!backupId) {
          await message.reply(
            v2Msg(
              buildNoticeCard(
                'warning',
                ctx.i18n.t(lang, 'commands.restore.progressTitle'),
                '`.yedek yukle <yedek_id> [birlestir|tam|secici] [kategoriler]`',
              ),
            ),
          );
          return;
        }
        const record = ctx.backupRepo.findByGuildAndId(guild.id, backupId);
        if (!record) {
          await message.reply(
            v2Msg(
              buildNoticeCard(
                'error',
                ctx.i18n.t(lang, 'commands.restore.progressTitle'),
                ctx.i18n.t(lang, 'common.backupNotFound', { backupId }),
              ),
            ),
          );
          return;
        }
        let selectedCategories: BackupCategory[] = [...record.categories];
        if (mode === 'selective' && rawCategories) {
          const parsed = ValidationService.resolveCategories('custom', rawCategories);
          selectedCategories = parsed.categories.filter((c) => record.categories.includes(c));
        }
        const statusMsg = await message.reply(
          v2Msg(buildNoticeCard('info', ctx.i18n.t(lang, 'commands.restore.confirmTitle'), `${EMOJI.load} ...`)),
        );
        const confirmed = await askMessageConfirmation(
          statusMsg,
          message.author.id,
          {
            accentColor: mode === 'full' ? EMBED_COLORS.ERROR : EMBED_COLORS.WARNING,
            title: `${EMOJI.restore} ${ctx.i18n.t(lang, 'commands.restore.confirmTitle')}`,
            subtitle: ctx.i18n.t(lang, 'commands.restore.confirmDesc', {
              backupId,
              mode: ctx.i18n.t(lang, `restoreModes.${mode}`),
              categories: selectedCategories.map((c) => ctx.i18n.t(lang, `categories.${c}`)).join(', '),
            }),
            details: mode === 'full' ? `${EMOJI.warn} ${ctx.i18n.t(lang, 'commands.restore.confirmFullWarning')}` : undefined,
          },
          ctx.i18n,
          lang,
        );
        if (!confirmed) {
          await statusMsg.edit(
            v2Msg(
              buildNoticeCard('info', ctx.i18n.t(lang, 'commands.restore.confirmTitle'), ctx.i18n.t(lang, 'common.operationCancelled')),
            ),
          );
          return;
        }
        const progress = new ProgressService(selectedCategories, async () => {
          await statusMsg
            .edit(
              v2Msg(
                buildV2Card({
                  accentColor: EMBED_COLORS.INFO,
                  title: `${EMOJI.load} ${ctx.i18n.t(lang, 'commands.restore.progressTitle')}`,
                  subtitle: ctx.i18n.t(lang, 'commands.restore.progressDesc', { backupId }),
                  sections: [{ body: progress.formatForEmbed(ctx.i18n, lang) }],
                }),
              ),
            )
            .catch(() => undefined);
        });
        const report = await ctx.restoreManager.restoreBackup(
          guild,
          {
            backupId,
            mode,
            categories: selectedCategories,
            requestedBy: message.author.id,
            language: lang,
            allowDestructiveDelete: mode === 'full',
            restoreMessages: false,
            maxMessagesPerChannel: 0,
          },
          progress,
        );
        const succeeded = report.reports.reduce((a, r) => a + r.succeeded, 0);
        const skipped = report.reports.reduce((a, r) => a + r.skipped, 0);
        const failed = report.reports.reduce((a, r) => a + r.failed, 0);
        const statusIcon = report.status === 'completed' ? EMOJI.ok : report.status === 'partial' ? EMOJI.warn : EMOJI.err;
        await statusMsg.edit(
          v2Msg(
            buildV2Card({
              accentColor: report.status === 'completed' ? EMBED_COLORS.SUCCESS : report.status === 'partial' ? EMBED_COLORS.WARNING : EMBED_COLORS.ERROR,
              title: `${statusIcon} ${ctx.i18n.t(lang, report.status === 'completed' ? 'commands.restore.successTitle' : report.status === 'partial' ? 'commands.restore.partialTitle' : 'commands.restore.failedTitle')}`,
              sections: [
                {
                  body: [
                    `${EMOJI.shield} **${ctx.i18n.t(lang, 'common.backupId')}:** \`${backupId}\``,
                    `${EMOJI.restore} **${ctx.i18n.t(lang, 'common.duration')}:** \`${formatDuration(report.durationMs)}\``,
                    `${statusIcon} ${ctx.i18n.t(lang, 'commands.restore.statsLine', { succeeded, skipped, failed })}`,
                  ].join('\n'),
                },
              ],
              footer: formatUtcNow(),
            }),
          ),
        );
        break;
      }

      case 'transfer': {
        const backupId = args[0];
        const targetGuildId = args[1];
        const mode = parseMode(args[2]) ?? 'merge';
        const rawCategories = args[3];
        if (!backupId || !targetGuildId || !SNOWFLAKE_REGEX.test(targetGuildId)) {
          await message.reply(
            v2Msg(
              buildNoticeCard(
                'warning',
                lang === 'tr' ? 'Yedek Aktarma' : 'Backup Transfer',
                '`.yedek aktar <yedek_id> <hedef_sunucu_id> [birlestir|tam|secici] [kategoriler]`',
              ),
            ),
          );
          return;
        }
        if (targetGuildId === guild.id) {
          await message.reply(
            v2Msg(
              buildNoticeCard(
                'warning',
                lang === 'tr' ? 'Aynı Sunucu' : 'Same Server',
                lang === 'tr'
                  ? 'Aynı sunucu için `.yedek yukle` kullan.'
                  : 'Use `.backup restore` for the same server.',
              ),
            ),
          );
          return;
        }
        const record = ctx.backupRepo.findByGuildAndId(guild.id, backupId);
        if (!record) {
          await message.reply(
            v2Msg(buildNoticeCard('error', lang === 'tr' ? 'Yedek Aktarma' : 'Backup Transfer', ctx.i18n.t(lang, 'common.backupNotFound', { backupId }))),
          );
          return;
        }
        const targetGuild =
          message.client.guilds.cache.get(targetGuildId) ??
          (await message.client.guilds.fetch(targetGuildId).catch(() => null));
        if (!targetGuild) {
          await message.reply(
            v2Msg(
              buildNoticeCard(
                'error',
                lang === 'tr' ? 'Hedef Sunucu Bulunamadı' : 'Target Server Not Found',
                lang === 'tr' ? 'Bot hedef sunucuda ekli değil.' : 'Bot is not in the target server.',
              ),
            ),
          );
          return;
        }
        const targetMember = (await targetGuild.members.fetch(message.author.id).catch(() => null)) as GuildMember | null;
        if (!targetMember || !ctx.permissions.canExecute('transfer', ctx.permissions.actorFromMember(targetMember))) {
          await message.reply(
            v2Msg(
              buildNoticeCard(
                'error',
                lang === 'tr' ? 'Yetkisiz İşlem' : 'Unauthorized',
                lang === 'tr'
                  ? `\`${targetGuild.name}\` sunucusunda da Yönetici / Sunucu Sahibi olman gerekiyor.`
                  : `You must also be Administrator / Owner in \`${targetGuild.name}\`.`,
              ),
            ),
          );
          return;
        }
        let selectedCategories: BackupCategory[] = [...record.categories];
        if (mode === 'selective' && rawCategories) {
          const parsed = ValidationService.resolveCategories('custom', rawCategories);
          selectedCategories = parsed.categories.filter((c) => record.categories.includes(c));
        }
        const statusMsg = await message.reply(
          v2Msg(buildNoticeCard('info', lang === 'tr' ? 'Yedek Aktarma' : 'Backup Transfer', `${EMOJI.load} ...`)),
        );
        const confirmed = await askMessageConfirmation(
          statusMsg,
          message.author.id,
          {
            accentColor: mode === 'full' ? EMBED_COLORS.ERROR : EMBED_COLORS.WARNING,
            title: `${EMOJI.diff} ${lang === 'tr' ? 'Sunucuya Yedek Aktarma Onayı' : 'Confirm Backup Transfer'}`,
            subtitle: `**${guild.name}** → **${targetGuild.name}**\n\`${record.id}\` · ${ctx.i18n.t(lang, `restoreModes.${mode}`)}`,
          },
          ctx.i18n,
          lang,
        );
        if (!confirmed) {
          await statusMsg.edit(
            v2Msg(buildNoticeCard('info', lang === 'tr' ? 'Yedek Aktarma' : 'Backup Transfer', ctx.i18n.t(lang, 'common.operationCancelled'))),
          );
          return;
        }
        const cloned = await ctx.backupManager.cloneBackupToGuild(
          guild.id,
          record.id,
          targetGuild.id,
          message.author.id,
          { customName: `${record.name} (${guild.name})`, language: lang },
        );
        const progress = new ProgressService(selectedCategories, async () => {
          await statusMsg
            .edit(
              v2Msg(
                buildV2Card({
                  accentColor: EMBED_COLORS.INFO,
                  title: `${EMOJI.load} ${lang === 'tr' ? 'Yedek Aktarılıyor...' : 'Transferring...'}`,
                  subtitle: `**${guild.name}** → **${targetGuild.name}**`,
                  sections: [{ body: progress.formatForEmbed(ctx.i18n, lang) }],
                }),
              ),
            )
            .catch(() => undefined);
        });
        const report = await ctx.restoreManager.restoreBackup(
          targetGuild,
          {
            backupId: cloned.id,
            mode,
            categories: selectedCategories,
            requestedBy: message.author.id,
            language: lang,
            allowDestructiveDelete: mode === 'full',
            restoreMessages: false,
            maxMessagesPerChannel: 0,
          },
          progress,
        );
        const succeeded = report.reports.reduce((a, r) => a + r.succeeded, 0);
        const skipped = report.reports.reduce((a, r) => a + r.skipped, 0);
        const failed = report.reports.reduce((a, r) => a + r.failed, 0);
        const statusIcon = report.status === 'completed' ? EMOJI.ok : report.status === 'partial' ? EMOJI.warn : EMOJI.err;
        await statusMsg.edit(
          v2Msg(
            buildV2Card({
              accentColor: report.status === 'completed' ? EMBED_COLORS.SUCCESS : report.status === 'partial' ? EMBED_COLORS.WARNING : EMBED_COLORS.ERROR,
              title: `${statusIcon} ${lang === 'tr' ? 'Yedek Aktarma Tamamlandı' : 'Backup Transfer Completed'}`,
              sections: [
                {
                  body: [
                    `${EMOJI.diff} **${guild.name}** → **${targetGuild.name}**`,
                    `${EMOJI.shield} **${lang === 'tr' ? 'Hedef Yedek ID' : 'Target Backup ID'}:** \`${cloned.id}\``,
                    `${statusIcon} ${ctx.i18n.t(lang, 'commands.restore.statsLine', { succeeded, skipped, failed })}`,
                  ].join('\n'),
                },
              ],
              footer: formatUtcNow(),
            }),
          ),
        );
        break;
      }

      case 'delete': {
        const backupId = args[0];
        if (!backupId) {
          await message.reply(
            v2Msg(buildNoticeCard('warning', ctx.i18n.t(lang, 'commands.delete.confirmTitle'), '`.yedek sil <yedek_id>`')),
          );
          return;
        }
        const record = ctx.backupRepo.findByGuildAndId(guild.id, backupId);
        if (!record) {
          await message.reply(
            v2Msg(buildNoticeCard('error', ctx.i18n.t(lang, 'commands.delete.confirmTitle'), ctx.i18n.t(lang, 'common.backupNotFound', { backupId }))),
          );
          return;
        }
        const statusMsg = await message.reply(
          v2Msg(buildNoticeCard('warning', ctx.i18n.t(lang, 'commands.delete.confirmTitle'), `${EMOJI.load} ...`)),
        );
        const confirmed = await askMessageConfirmation(
          statusMsg,
          message.author.id,
          {
            accentColor: EMBED_COLORS.WARNING,
            title: `${EMOJI.trash} ${ctx.i18n.t(lang, 'commands.delete.confirmTitle')}`,
            subtitle: ctx.i18n.t(lang, 'commands.delete.confirmDesc', { backupId: record.id, name: record.name }),
          },
          ctx.i18n,
          lang,
        );
        if (!confirmed) {
          await statusMsg.edit(
            v2Msg(buildNoticeCard('info', ctx.i18n.t(lang, 'commands.delete.confirmTitle'), ctx.i18n.t(lang, 'common.operationCancelled'))),
          );
          return;
        }
        await ctx.backupManager.deleteBackup(guild.id, record.id, message.author.id);
        await statusMsg.edit(
          v2Msg(
            buildV2Card({
              accentColor: EMBED_COLORS.SUCCESS,
              title: `${EMOJI.ok} ${ctx.i18n.t(lang, 'commands.delete.successTitle')}`,
              subtitle: ctx.i18n.t(lang, 'commands.delete.successDesc', { backupId: record.id }),
            }),
          ),
        );
        break;
      }

      case 'export': {
        const backupId = args[0];
        if (!backupId) {
          await message.reply(
            v2Msg(buildNoticeCard('warning', ctx.i18n.t(lang, 'commands.export.successTitle'), '`.yedek disa_aktar <yedek_id>`')),
          );
          return;
        }
        const exported = await ctx.backupManager.exportBackupToZip(guild.id, backupId, message.author.id);
        const card = buildV2Card({
          accentColor: exported.sizeBytes <= DISCORD_ATTACHMENT_LIMIT_BYTES ? EMBED_COLORS.SUCCESS : EMBED_COLORS.WARNING,
          title: `${EMOJI.zip} ${ctx.i18n.t(lang, 'commands.export.successTitle')}`,
          subtitle: ctx.i18n.t(lang, 'commands.export.successDesc', {
            backupId,
            fileName: exported.fileName,
            size: formatBytes(exported.sizeBytes),
          }),
          footer: formatUtcNow(),
        });
        if (exported.sizeBytes <= DISCORD_ATTACHMENT_LIMIT_BYTES) {
          await message.reply(v2Msg(card, [new AttachmentBuilder(exported.zipPath, { name: exported.fileName })]));
        } else {
          await message.reply(v2Msg(card));
        }
        break;
      }

      case 'compare': {
        const leftId = args[0];
        const rightId = args[1];
        if (!leftId || !rightId) {
          await message.reply(
            v2Msg(buildNoticeCard('warning', ctx.i18n.t(lang, 'commands.compare.title'), '`.yedek karsilastir <eski_id> <yeni_id>`')),
          );
          return;
        }
        const left = ctx.backupRepo.findByGuildAndId(guild.id, leftId);
        const right = ctx.backupRepo.findByGuildAndId(guild.id, rightId);
        if (!left || !right) {
          await message.reply(
            v2Msg(buildNoticeCard('error', ctx.i18n.t(lang, 'commands.compare.title'), ctx.i18n.t(lang, 'common.backupNotFound', { backupId: !left ? leftId : rightId }))),
          );
          return;
        }
        const diff = await ctx.comparator.compare(left.directoryPath, left.id, right.directoryPath, right.id);
        const total = diff.summary.added + diff.summary.removed + diff.summary.modified;
        const formatItems = (items: readonly RestoreDiffItem[]) =>
          items.slice(0, 10).map((i) => `${i.status === 'added' ? EMOJI.ok : i.status === 'removed' ? EMOJI.err : EMOJI.warn} ${i.name}`).join('\n');
        const sections: V2CardSection[] = [];
        for (const [label, items] of [
          [ctx.i18n.t(lang, 'categories.server'), diff.server],
          [ctx.i18n.t(lang, 'categories.roles'), diff.roles],
          [ctx.i18n.t(lang, 'categories.channels'), diff.channels],
          [ctx.i18n.t(lang, 'categories.permissions'), diff.permissions],
          [ctx.i18n.t(lang, 'categories.emojis'), diff.emojis],
          [ctx.i18n.t(lang, 'categories.stickers'), diff.stickers],
        ] as Array<[string, RestoreDiffItem[]]>) {
          if (items.length > 0) sections.push({ heading: `${label} (${items.length})`, body: formatItems(items) });
        }
        await message.reply(
          v2Msg(
            buildV2Card({
              accentColor: EMBED_COLORS.INFO,
              title: `${EMOJI.diff} ${ctx.i18n.t(lang, 'commands.compare.title')}`,
              subtitle: total === 0 ? ctx.i18n.t(lang, 'commands.compare.noDifferences') : `${ctx.i18n.t(lang, 'commands.compare.summary', diff.summary)}\n\`${left.id}\` ↔ \`${right.id}\``,
              sections,
            }),
          ),
        );
        break;
      }

      case 'settings': {
        let updatedLang = lang;
        let changed = false;
        let schedule = ctx.scheduleRepo.findByGuild(guild.id);
        for (let i = 0; i < args.length; i += 2) {
          const key = args[i]?.toLowerCase();
          const val = args[i + 1]?.toLowerCase();
          if (!key || !val) continue;
          if ((key === 'dil' || key === 'lang') && (val === 'tr' || val === 'en')) {
            ctx.settingsRepo.upsert(guild.id, { language: val });
            updatedLang = val;
            changed = true;
          } else if (key === 'oto' || key === 'auto') {
            const enabled = val === 'acik' || val === 'açık' || val === 'on' || val === 'true';
            schedule = ctx.scheduleRepo.upsert({
              guildId: guild.id,
              enabled,
              frequency: schedule?.frequency ?? 'daily',
              createdBy: message.author.id,
            });
            changed = true;
          } else if (key === 'siklik' || key === 'freq') {
            const freq = parseFrequency(val);
            if (freq) {
              schedule = ctx.scheduleRepo.upsert({
                guildId: guild.id,
                enabled: schedule?.enabled ?? true,
                frequency: freq,
                createdBy: message.author.id,
              });
              changed = true;
            }
          }
        }
        await message.reply(
          v2Msg(
            buildV2Card({
              accentColor: changed ? EMBED_COLORS.SUCCESS : EMBED_COLORS.PRIMARY,
              title: `${changed ? EMOJI.ok : EMOJI.gear} ${ctx.i18n.t(updatedLang, changed ? 'commands.settings.updatedTitle' : 'commands.settings.title')}`,
              subtitle: guild.name,
              sections: [
                {
                  body: [
                    `${EMOJI.info} **${ctx.i18n.t(updatedLang, 'commands.settings.languageLabel')}:** \`${updatedLang.toUpperCase()}\``,
                    `${schedule?.enabled ? EMOJI.ok : EMOJI.warn} **${ctx.i18n.t(updatedLang, 'commands.settings.autoBackupLabel')}:** ${ctx.i18n.t(updatedLang, schedule?.enabled ? 'common.enabled' : 'common.disabled')}`,
                    `${EMOJI.load} **${ctx.i18n.t(updatedLang, 'commands.settings.frequencyLabel')}:** ${schedule ? `\`${schedule.frequency} (${schedule.intervalMinutes} dk)\`` : ctx.i18n.t(updatedLang, 'common.none')}`,
                  ].join('\n'),
                },
              ],
            }),
          ),
        );
        break;
      }

      case 'import': {
        await message.reply(
          v2Msg(
            buildNoticeCard(
              'info',
              ctx.i18n.t(lang, 'commands.import.successTitle'),
              lang === 'tr'
                ? 'ZIP içe aktarma için `/yedek ice_aktar` slash komutunu kullan.'
                : 'Use `/backup import` slash command to import ZIP backups.',
            ),
          ),
        );
        break;
      }
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    ctx.logger.error('Prefix command failed', { guildId: guild.id, userId: message.author.id, subcommand, error: errMsg });
    await message
      .reply(
        v2Msg(
          buildNoticeCard('error', ctx.i18n.t(lang, 'common.errors'), ctx.i18n.t(lang, 'common.unknownError', { message: errMsg })),
        ),
      )
      .catch(() => undefined);
  }
}
