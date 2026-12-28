import type { ChatInputCommandInteraction } from 'discord.js';
import { EMBED_COLORS, type SupportedLanguage } from '../../config/constants.js';
import { formatBytes } from '../../utils/helpers.js';
import { buildNoticeCard, buildV2Card, EMOJI, formatUtcNow, v2Reply } from '../../utils/ui.js';
import type { CommandContext } from '../types.js';

export async function handleList(
  interaction: ChatInputCommandInteraction,
  ctx: CommandContext,
  lang: SupportedLanguage,
): Promise<void> {
  const guild = interaction.guild!;
  const backups = ctx.backupRepo.listByGuild(guild.id, 20);

  if (backups.length === 0) {
    await interaction.editReply(
      v2Reply(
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
    const statusIcon = b.status === 'completed' ? EMOJI.ok : b.status === 'partial' ? EMOJI.warn : EMOJI.err;
    return `${statusIcon} **${b.name}** — \`${b.id}\`\n${EMOJI.save} ${ctx.i18n.t(lang, `types.${b.type}`)} · \`${formatBytes(b.sizeBytes)}\` · \`${date} UTC\``;
  });

  const card = buildV2Card({
    accentColor: EMBED_COLORS.PRIMARY,
    title: `${EMOJI.save} ${ctx.i18n.t(lang, 'commands.list.title')}`,
    subtitle: guild.name,
    sections: [{ body: lines.join('\n\n').slice(0, 3800) }],
    footer: `${ctx.i18n.t(lang, 'commands.list.total', { count: backups.length })} • ${formatUtcNow()}`,
  });

  await interaction.editReply(v2Reply(card));
}
