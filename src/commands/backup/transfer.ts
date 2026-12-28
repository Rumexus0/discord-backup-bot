import type { ChatInputCommandInteraction, GuildMember } from 'discord.js';
import {
  EMBED_COLORS,
  SNOWFLAKE_REGEX,
  type BackupCategory,
  type RestoreMode,
  type SupportedLanguage,
} from '../../config/constants.js';
import { ProgressService } from '../../services/ProgressService.js';
import { ValidationService } from '../../services/ValidationService.js';
import { formatDuration } from '../../utils/helpers.js';
import { buildNoticeCard, buildV2Card, formatUtcNow, getEmoji, v2Reply, type V2CardSection } from '../../utils/ui.js';
import { askConfirmation, type CommandContext } from '../types.js';

export async function handleTransfer(
  interaction: ChatInputCommandInteraction,
  ctx: CommandContext,
  lang: SupportedLanguage,
): Promise<void> {
  const sourceGuild = interaction.guild!;
  const backupId = interaction.options.getString('backup_id', true);
  const targetGuildId = interaction.options.getString('target_guild_id', true).trim();
  const mode = (interaction.options.getString('mode') as RestoreMode | null) ?? 'merge';
  const rawCategories = interaction.options.getString('categories');

  if (!SNOWFLAKE_REGEX.test(targetGuildId)) {
    await interaction.editReply(
      v2Reply(
        buildNoticeCard(
          'error',
          lang === 'tr' ? 'Geçersiz Sunucu ID' : 'Invalid Guild ID',
          lang === 'tr'
            ? `\`${targetGuildId}\` geçerli bir Discord sunucu ID'si değil.`
            : `\`${targetGuildId}\` is not a valid Discord guild ID.`,
        ),
      ),
    );
    return;
  }

  if (targetGuildId === sourceGuild.id) {
    await interaction.editReply(
      v2Reply(
        buildNoticeCard(
          'warning',
          lang === 'tr' ? 'Aynı Sunucu' : 'Same Server',
          lang === 'tr'
            ? 'Aynı sunucuya aktarma yerine `/yedek yukle` komutunu kullan.'
            : 'Use `/backup restore` to restore inside the same server.',
        ),
      ),
    );
    return;
  }

  const record = ctx.backupRepo.findByGuildAndId(sourceGuild.id, backupId);
  if (!record) {
    await interaction.editReply(
      v2Reply(
        buildNoticeCard(
          'error',
          lang === 'tr' ? 'Yedek Aktarma' : 'Backup Transfer',
          ctx.i18n.t(lang, 'common.backupNotFound', { backupId }),
        ),
      ),
    );
    return;
  }

  const targetGuild =
    interaction.client.guilds.cache.get(targetGuildId) ??
    (await interaction.client.guilds.fetch(targetGuildId).catch(() => null));

  if (!targetGuild) {
    await interaction.editReply(
      v2Reply(
        buildNoticeCard(
          'error',
          lang === 'tr' ? 'Hedef Sunucu Bulunamadı' : 'Target Server Not Found',
          lang === 'tr'
            ? 'Bot hedef sunucuda ekli değil. Önce botu hedef sunucuya davet et.'
            : 'The bot is not in the target server. Invite the bot there first.',
        ),
      ),
    );
    return;
  }

  const targetMember = (await targetGuild.members
    .fetch(interaction.user.id)
    .catch(() => null)) as GuildMember | null;

  if (
    !targetMember ||
    !ctx.permissions.canExecute('transfer', ctx.permissions.actorFromMember(targetMember))
  ) {
    ctx.logger.audit({
      guildId: targetGuild.id,
      userId: interaction.user.id,
      action: 'backup.transfer',
      targetId: backupId,
      status: 'denied',
    });
    await interaction.editReply(
      v2Reply(
        buildNoticeCard(
          'error',
          lang === 'tr' ? 'Yetkisiz İşlem' : 'Unauthorized',
          lang === 'tr'
            ? `\`${targetGuild.name}\` sunucusunda da **Yönetici / Sunucu Sahibi** olman gerekiyor.`
            : `You must also have **Administrator / Owner** permission in \`${targetGuild.name}\`.`,
        ),
      ),
    );
    return;
  }

  let selectedCategories: BackupCategory[] = [...record.categories];
  if (mode === 'selective' && rawCategories) {
    const parsed = ValidationService.resolveCategories('custom', rawCategories);
    if (parsed.invalid.length > 0 || parsed.categories.length === 0) {
      await interaction.editReply(
        v2Reply(
          buildNoticeCard(
            'error',
            lang === 'tr' ? 'Geçersiz Kategoriler' : 'Invalid Categories',
            ctx.i18n.t(lang, 'commands.create.invalidCategories', {
              invalid: parsed.invalid.join(', ') || 'empty',
              valid: record.categories.join(', '),
            }),
          ),
        ),
      );
      return;
    }
    selectedCategories = parsed.categories.filter((c) => record.categories.includes(c));
  }

  const confirmed = await askConfirmation(
    interaction,
    {
      accentColor: mode === 'full' ? EMBED_COLORS.ERROR : EMBED_COLORS.WARNING,
      title: `${getEmoji('diff')} ${lang === 'tr' ? 'Sunucuya Yedek Aktarma Onayı' : 'Confirm Backup Transfer'}`,
      subtitle:
        lang === 'tr'
          ? `**Kaynak:** ${sourceGuild.name} → **Hedef:** ${targetGuild.name}\n**Yedek:** \`${record.id}\` · **Mod:** ${ctx.i18n.t(lang, `restoreModes.${mode}`)}`
          : `**Source:** ${sourceGuild.name} → **Target:** ${targetGuild.name}\n**Backup:** \`${record.id}\` · **Mode:** ${ctx.i18n.t(lang, `restoreModes.${mode}`)}`,
      details:
        `${selectedCategories.map((c) => `\`${ctx.i18n.t(lang, `categories.${c}`)}\``).join('  ')}` +
        (mode === 'full'
          ? `\n\n${getEmoji('warn')} ${lang === 'tr' ? 'DİKKAT: Tam mod hedef sunucudaki fazlalık rol ve kanalları siler!' : 'WARNING: Full mode deletes extra roles and channels on the target server!'}`
          : ''),
    },
    ctx.i18n,
    lang,
  );

  if (!confirmed) {
    await interaction.editReply(
      v2Reply(
        buildNoticeCard(
          'info',
          lang === 'tr' ? 'Yedek Aktarma' : 'Backup Transfer',
          ctx.i18n.t(lang, 'common.operationCancelled'),
        ),
      ),
    );
    return;
  }

  const cloned = await ctx.backupManager.cloneBackupToGuild(
    sourceGuild.id,
    record.id,
    targetGuild.id,
    interaction.user.id,
    { customName: `${record.name} (${sourceGuild.name})`, language: lang },
  );

  const renderProgress = () =>
    buildV2Card({
      accentColor: EMBED_COLORS.INFO,
      title: `${getEmoji('load')} ${lang === 'tr' ? 'Yedek Hedef Sunucuya Aktarılıyor...' : 'Transferring Backup...'}`,
      subtitle: `${sourceGuild.name} → **${targetGuild.name}**`,
      sections: [{ body: progress.formatForEmbed(ctx.i18n, lang) }],
      footer: formatUtcNow(),
    });

  const progress = new ProgressService(selectedCategories, async () => {
    await interaction.editReply(v2Reply(renderProgress())).catch(() => undefined);
  });

  await interaction.editReply(v2Reply(renderProgress()));

  const report = await ctx.restoreManager.restoreBackup(
    targetGuild,
    {
      backupId: cloned.id,
      mode,
      categories: selectedCategories,
      requestedBy: interaction.user.id,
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
  const statusIcon =
    report.status === 'completed'
      ? getEmoji('ok')
      : report.status === 'partial'
        ? getEmoji('warn')
        : getEmoji('err');

  const sections: V2CardSection[] = [
    {
      body: [
        `${getEmoji('diff')} **${sourceGuild.name}** → **${targetGuild.name}**`,
        `${getEmoji('shield')} **${lang === 'tr' ? 'Hedef Yedek ID' : 'Target Backup ID'}:** \`${cloned.id}\``,
        `${getEmoji('restore')} **${ctx.i18n.t(lang, 'common.duration')}:** \`${formatDuration(report.durationMs)}\``,
        `${statusIcon} ${ctx.i18n.t(lang, 'commands.restore.statsLine', { succeeded, skipped, failed })}`,
      ].join('\n'),
    },
  ];

  const errors = report.reports.flatMap((r) => r.errors);
  if (errors.length > 0) {
    sections.push({
      heading: `${getEmoji('err')} ${ctx.i18n.t(lang, 'common.errors')} (${errors.length})`,
      body: errors.slice(0, 5).map((e) => `• ${e}`).join('\n').slice(0, 1024),
    });
  }

  await interaction.editReply(
    v2Reply(
      buildV2Card({
        accentColor:
          report.status === 'completed'
            ? EMBED_COLORS.SUCCESS
            : report.status === 'partial'
              ? EMBED_COLORS.WARNING
              : EMBED_COLORS.ERROR,
        title: `${statusIcon} ${lang === 'tr' ? 'Yedek Aktarma Tamamlandı' : 'Backup Transfer Completed'}`,
        sections,
        footer: formatUtcNow(),
      }),
    ),
  );
}
