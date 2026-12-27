import { EmbedBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { EMBED_COLORS, type SupportedLanguage } from '../../config/constants.js';
import type { RestoreDiffItem } from '../../types/restore.js';
import type { CommandContext } from '../types.js';

function formatDiffSection(items: readonly RestoreDiffItem[]): string {
  if (items.length === 0) return '';
  return items
    .slice(0, 10)
    .map((item) => {
      const symbol = item.status === 'added' ? '➕' : item.status === 'removed' ? '➖' : '✏️';
      const detail = item.details?.length ? ` (${item.details.join(', ')})` : '';
      return `${symbol} ${item.name}${detail}`;
    })
    .join('\n')
    .slice(0, 1024);
}

export async function handleCompare(
  interaction: ChatInputCommandInteraction,
  ctx: CommandContext,
  lang: SupportedLanguage,
): Promise<void> {
  const guild = interaction.guild!;
  const leftId = interaction.options.getString('left_backup_id', true);
  const rightId = interaction.options.getString('right_backup_id', true);

  const left = ctx.backupRepo.findByGuildAndId(guild.id, leftId);
  if (!left) {
    await interaction.editReply(ctx.i18n.t(lang, 'common.backupNotFound', { backupId: leftId }));
    return;
  }
  const right = ctx.backupRepo.findByGuildAndId(guild.id, rightId);
  if (!right) {
    await interaction.editReply(ctx.i18n.t(lang, 'common.backupNotFound', { backupId: rightId }));
    return;
  }

  const diff = await ctx.comparator.compare(
    left.directoryPath,
    left.id,
    right.directoryPath,
    right.id,
  );

  const totalDiffs = diff.summary.added + diff.summary.removed + diff.summary.modified;
  const embed = new EmbedBuilder()
    .setColor(EMBED_COLORS.INFO)
    .setTitle(ctx.i18n.t(lang, 'commands.compare.title'))
    .setDescription(
      totalDiffs === 0
        ? ctx.i18n.t(lang, 'commands.compare.noDifferences')
        : `${ctx.i18n.t(lang, 'commands.compare.summary', diff.summary)}\n\`${left.id}\` ↔ \`${right.id}\``,
    )
    .setTimestamp();

  const sections: Array<[string, RestoreDiffItem[]]> = [
    [ctx.i18n.t(lang, 'categories.server'), diff.server],
    [ctx.i18n.t(lang, 'categories.roles'), diff.roles],
    [ctx.i18n.t(lang, 'categories.channels'), diff.channels],
    [ctx.i18n.t(lang, 'categories.permissions'), diff.permissions],
    [ctx.i18n.t(lang, 'categories.emojis'), diff.emojis],
    [ctx.i18n.t(lang, 'categories.stickers'), diff.stickers],
  ];

  for (const [label, items] of sections) {
    if (items.length > 0) {
      embed.addFields({ name: `${label} (${items.length})`, value: formatDiffSection(items) });
    }
  }

  await interaction.editReply({ embeds: [embed] });
}
