import type { ChatInputCommandInteraction } from 'discord.js';
import { EMBED_COLORS, type SupportedLanguage } from '../../config/constants.js';
import { formatBytes, formatDuration } from '../../utils/helpers.js';
import { buildNoticeCard, buildV2Card, EMOJI, formatUtcNow, v2Reply } from '../../utils/ui.js';
import type { CommandContext } from '../types.js';

export async function handleInfo(
  interaction: ChatInputCommandInteraction,
  ctx: CommandContext,
  lang: SupportedLanguage,
): Promise<void> {
  const guild = interaction.guild!;
  const backupId = interaction.options.getString('backup_id', true);
  const record = ctx.backupRepo.findByGuildAndId(guild.id, backupId);

  if (!record) {
    await interaction.editReply(
      v2Reply(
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

  const metaLines = [
    `${EMOJI.shield} **${ctx.i18n.t(lang, 'common.backupId')}:** \`${record.id}\``,
    `${EMOJI.save} **${ctx.i18n.t(lang, 'common.type')}:** ${ctx.i18n.t(lang, `types.${record.type}`)} · **${ctx.i18n.t(lang, 'common.status')}:** ${statusText}`,
    `${EMOJI.zip} **${ctx.i18n.t(lang, 'common.size')}:** \`${formatBytes(record.sizeBytes)}\` · **${ctx.i18n.t(lang, 'common.duration')}:** \`${formatDuration(record.durationMs)}\``,
    `${EMOJI.gear} **${ctx.i18n.t(lang, 'commands.info.automatic')}:** ${ctx.i18n.t(lang, record.isAutomatic ? 'common.yes' : 'common.no')} · **${ctx.i18n.t(lang, 'common.createdBy')}:** <@${record.createdBy}>`,
    `${EMOJI.info} **${ctx.i18n.t(lang, 'commands.info.integrity')}:** ${integrityText}`,
    `-# **SHA-256:** \`${record.manifestChecksum.slice(0, 32)}...\``,
  ];

  const sections = [
    { body: metaLines.join('\n') },
    {
      heading: ctx.i18n.t(lang, 'common.categories'),
      body: record.categories.map((c) => `\`${ctx.i18n.t(lang, `categories.${c}`)}\``).join('  '),
    },
  ];

  if (!validation.valid) {
    sections.push({
      heading: `${EMOJI.err} ${ctx.i18n.t(lang, 'common.errors')}`,
      body: validation.errors.slice(0, 5).map((e) => `• ${e}`).join('\n').slice(0, 1024),
    });
  }

  const card = buildV2Card({
    accentColor: validation.valid ? EMBED_COLORS.INFO : EMBED_COLORS.WARNING,
    title: `${EMOJI.info} ${ctx.i18n.t(lang, 'commands.info.title')} — ${record.name}`,
    sections,
    footer: `${record.createdAt.slice(0, 19).replace('T', ' ')} UTC • ${formatUtcNow()}`,
  });

  await interaction.editReply(v2Reply(card));
}
