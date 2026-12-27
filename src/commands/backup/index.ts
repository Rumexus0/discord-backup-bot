import {
  ChannelType,
  MessageFlags,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type GuildMember,
} from 'discord.js';
import type { BackupAction } from '../../services/PermissionService.js';
import type { I18nService } from '../../services/I18nService.js';
import type { CommandContext } from '../types.js';
import { handleCompare } from './compare.js';
import { handleCreate } from './create.js';
import { handleDelete } from './delete.js';
import { handleExport } from './export.js';
import { handleHelp } from './help.js';
import { handleImport } from './import.js';
import { handleInfo } from './info.js';
import { handleList } from './list.js';
import { handleRestore } from './restore.js';
import { handleSettings } from './settings.js';

export function buildBackupCommand(i18n: I18nService): SlashCommandBuilder {
  const builder = new SlashCommandBuilder()
    .setName('backup')
    .setNameLocalizations({ tr: 'yedek' })
    .setDescription(i18n.t('en', 'commands.backup.description'))
    .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.backup.description') })
    .setDMPermission(false);

  builder.addSubcommand((sub) =>
    sub
      .setName('create')
      .setNameLocalizations({ tr: 'olustur' })
      .setDescription(i18n.t('en', 'commands.create.description'))
      .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.create.description') })
      .addStringOption((opt) =>
        opt
          .setName('name')
          .setNameLocalizations({ tr: 'ad' })
          .setDescription(i18n.t('en', 'commands.create.optName'))
          .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.create.optName') })
          .setMaxLength(100),
      )
      .addStringOption((opt) =>
        opt
          .setName('type')
          .setNameLocalizations({ tr: 'tur' })
          .setDescription(i18n.t('en', 'commands.create.optType'))
          .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.create.optType') })
          .addChoices(
            { name: 'Full', name_localizations: { tr: 'Tam Yedek' }, value: 'full' },
            { name: 'Structure', name_localizations: { tr: 'Yapı Yedeği' }, value: 'structure' },
            { name: 'Custom', name_localizations: { tr: 'Özel Yedek' }, value: 'custom' },
          ),
      )
      .addStringOption((opt) =>
        opt
          .setName('categories')
          .setNameLocalizations({ tr: 'kategoriler' })
          .setDescription(i18n.t('en', 'commands.create.optCategories'))
          .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.create.optCategories') }),
      )
      .addIntegerOption((opt) =>
        opt
          .setName('message_limit')
          .setNameLocalizations({ tr: 'mesaj_limiti' })
          .setDescription(i18n.t('en', 'commands.create.optMessageLimit'))
          .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.create.optMessageLimit') })
          .setMinValue(1)
          .setMaxValue(5000),
      ),
  );

  builder.addSubcommand((sub) =>
    sub
      .setName('list')
      .setNameLocalizations({ tr: 'liste' })
      .setDescription(i18n.t('en', 'commands.list.description'))
      .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.list.description') }),
  );

  builder.addSubcommand((sub) =>
    sub
      .setName('info')
      .setNameLocalizations({ tr: 'bilgi' })
      .setDescription(i18n.t('en', 'commands.info.description'))
      .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.info.description') })
      .addStringOption((opt) =>
        opt
          .setName('backup_id')
          .setNameLocalizations({ tr: 'yedek_id' })
          .setDescription(i18n.t('en', 'commands.info.optBackupId'))
          .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.info.optBackupId') })
          .setRequired(true),
      ),
  );

  builder.addSubcommand((sub) =>
    sub
      .setName('restore')
      .setNameLocalizations({ tr: 'yukle' })
      .setDescription(i18n.t('en', 'commands.restore.description'))
      .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.restore.description') })
      .addStringOption((opt) =>
        opt
          .setName('backup_id')
          .setNameLocalizations({ tr: 'yedek_id' })
          .setDescription(i18n.t('en', 'commands.restore.optBackupId'))
          .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.restore.optBackupId') })
          .setRequired(true),
      )
      .addStringOption((opt) =>
        opt
          .setName('mode')
          .setNameLocalizations({ tr: 'mod' })
          .setDescription(i18n.t('en', 'commands.restore.optMode'))
          .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.restore.optMode') })
          .setRequired(true)
          .addChoices(
            { name: 'Merge', name_localizations: { tr: 'Birleştir' }, value: 'merge' },
            { name: 'Full', name_localizations: { tr: 'Tam Geri Yükle' }, value: 'full' },
            { name: 'Selective', name_localizations: { tr: 'Seçici' }, value: 'selective' },
          ),
      )
      .addStringOption((opt) =>
        opt
          .setName('categories')
          .setNameLocalizations({ tr: 'kategoriler' })
          .setDescription(i18n.t('en', 'commands.restore.optCategories'))
          .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.restore.optCategories') }),
      )
      .addBooleanOption((opt) =>
        opt
          .setName('include_messages')
          .setNameLocalizations({ tr: 'mesajlari_dahil_et' })
          .setDescription(i18n.t('en', 'commands.restore.optIncludeMessages'))
          .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.restore.optIncludeMessages') }),
      ),
  );

  builder.addSubcommand((sub) =>
    sub
      .setName('delete')
      .setNameLocalizations({ tr: 'sil' })
      .setDescription(i18n.t('en', 'commands.delete.description'))
      .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.delete.description') })
      .addStringOption((opt) =>
        opt
          .setName('backup_id')
          .setNameLocalizations({ tr: 'yedek_id' })
          .setDescription(i18n.t('en', 'commands.delete.optBackupId'))
          .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.delete.optBackupId') })
          .setRequired(true),
      ),
  );

  builder.addSubcommand((sub) =>
    sub
      .setName('export')
      .setNameLocalizations({ tr: 'disa_aktar' })
      .setDescription(i18n.t('en', 'commands.export.description'))
      .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.export.description') })
      .addStringOption((opt) =>
        opt
          .setName('backup_id')
          .setNameLocalizations({ tr: 'yedek_id' })
          .setDescription(i18n.t('en', 'commands.export.optBackupId'))
          .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.export.optBackupId') })
          .setRequired(true),
      ),
  );

  builder.addSubcommand((sub) =>
    sub
      .setName('import')
      .setNameLocalizations({ tr: 'ice_aktar' })
      .setDescription(i18n.t('en', 'commands.import.description'))
      .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.import.description') })
      .addAttachmentOption((opt) =>
        opt
          .setName('file')
          .setNameLocalizations({ tr: 'dosya' })
          .setDescription(i18n.t('en', 'commands.import.optFile'))
          .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.import.optFile') })
          .setRequired(true),
      )
      .addStringOption((opt) =>
        opt
          .setName('name')
          .setNameLocalizations({ tr: 'ad' })
          .setDescription(i18n.t('en', 'commands.import.optName'))
          .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.import.optName') })
          .setMaxLength(100),
      ),
  );

  builder.addSubcommand((sub) =>
    sub
      .setName('compare')
      .setNameLocalizations({ tr: 'karsilastir' })
      .setDescription(i18n.t('en', 'commands.compare.description'))
      .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.compare.description') })
      .addStringOption((opt) =>
        opt
          .setName('left_backup_id')
          .setNameLocalizations({ tr: 'sol_yedek_id' })
          .setDescription(i18n.t('en', 'commands.compare.optLeft'))
          .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.compare.optLeft') })
          .setRequired(true),
      )
      .addStringOption((opt) =>
        opt
          .setName('right_backup_id')
          .setNameLocalizations({ tr: 'sag_yedek_id' })
          .setDescription(i18n.t('en', 'commands.compare.optRight'))
          .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.compare.optRight') })
          .setRequired(true),
      ),
  );

  builder.addSubcommand((sub) =>
    sub
      .setName('settings')
      .setNameLocalizations({ tr: 'ayarlar' })
      .setDescription(i18n.t('en', 'commands.settings.description'))
      .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.settings.description') })
      .addStringOption((opt) =>
        opt
          .setName('language')
          .setNameLocalizations({ tr: 'dil' })
          .setDescription(i18n.t('en', 'commands.settings.optLanguage'))
          .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.settings.optLanguage') })
          .addChoices(
            { name: 'Türkçe (tr)', value: 'tr' },
            { name: 'English (en)', value: 'en' },
          ),
      )
      .addIntegerOption((opt) =>
        opt
          .setName('message_limit')
          .setNameLocalizations({ tr: 'mesaj_limiti' })
          .setDescription(i18n.t('en', 'commands.settings.optMessageLimit'))
          .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.settings.optMessageLimit') })
          .setMinValue(1)
          .setMaxValue(5000),
      )
      .addBooleanOption((opt) =>
        opt
          .setName('auto_enabled')
          .setNameLocalizations({ tr: 'oto_yedek' })
          .setDescription(i18n.t('en', 'commands.settings.optAutoEnabled'))
          .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.settings.optAutoEnabled') }),
      )
      .addStringOption((opt) =>
        opt
          .setName('frequency')
          .setNameLocalizations({ tr: 'siklik' })
          .setDescription(i18n.t('en', 'commands.settings.optFrequency'))
          .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.settings.optFrequency') })
          .addChoices(
            { name: 'Hourly', name_localizations: { tr: 'Saatlik' }, value: 'hourly' },
            { name: 'Daily', name_localizations: { tr: 'Günlük' }, value: 'daily' },
            { name: 'Weekly', name_localizations: { tr: 'Haftalık' }, value: 'weekly' },
            { name: 'Custom', name_localizations: { tr: 'Özel' }, value: 'custom' },
          ),
      )
      .addIntegerOption((opt) =>
        opt
          .setName('interval_minutes')
          .setNameLocalizations({ tr: 'aralik_dakika' })
          .setDescription(i18n.t('en', 'commands.settings.optIntervalMinutes'))
          .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.settings.optIntervalMinutes') })
          .setMinValue(15)
          .setMaxValue(43200),
      )
      .addIntegerOption((opt) =>
        opt
          .setName('max_auto_backups')
          .setNameLocalizations({ tr: 'maks_oto_yedek' })
          .setDescription(i18n.t('en', 'commands.settings.optMaxAutoBackups'))
          .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.settings.optMaxAutoBackups') })
          .setMinValue(1)
          .setMaxValue(50),
      )
      .addChannelOption((opt) =>
        opt
          .setName('notification_channel')
          .setNameLocalizations({ tr: 'bildirim_kanali' })
          .setDescription(i18n.t('en', 'commands.settings.optNotificationChannel'))
          .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.settings.optNotificationChannel') })
          .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement),
      ),
  );

  builder.addSubcommand((sub) =>
    sub
      .setName('help')
      .setNameLocalizations({ tr: 'yardim' })
      .setDescription(i18n.t('en', 'commands.help.description'))
      .setDescriptionLocalizations({ tr: i18n.t('tr', 'commands.help.description') }),
  );

  return builder;
}

export async function handleBackupInteraction(
  interaction: ChatInputCommandInteraction,
  ctx: CommandContext,
): Promise<void> {
  if (!interaction.guild || !interaction.member) {
    await interaction.reply({
      content: ctx.i18n.t(ctx.config.defaultLanguage, 'common.guildOnly'),
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const settings = ctx.settingsRepo.getOrDefault(interaction.guild.id);
  const lang = settings.language;
  const subcommand = interaction.options.getSubcommand(true) as BackupAction;

  const actor = ctx.permissions.actorFromMember(interaction.member as GuildMember);
  if (!ctx.permissions.canExecute(subcommand, actor, settings)) {
    ctx.logger.audit({
      guildId: interaction.guild.id,
      userId: interaction.user.id,
      action: `backup.${subcommand}`,
      status: 'denied',
    });
    const key =
      subcommand === 'restore' || subcommand === 'delete' || subcommand === 'settings' || subcommand === 'import'
        ? 'common.unauthorizedAdmin'
        : 'common.unauthorized';
    await interaction.reply({
      content: ctx.i18n.t(lang, key),
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    switch (subcommand) {
      case 'create':
        await handleCreate(interaction, ctx, lang);
        break;
      case 'list':
        await handleList(interaction, ctx, lang);
        break;
      case 'info':
        await handleInfo(interaction, ctx, lang);
        break;
      case 'restore':
        await handleRestore(interaction, ctx, lang);
        break;
      case 'delete':
        await handleDelete(interaction, ctx, lang);
        break;
      case 'export':
        await handleExport(interaction, ctx, lang);
        break;
      case 'import':
        await handleImport(interaction, ctx, lang);
        break;
      case 'compare':
        await handleCompare(interaction, ctx, lang);
        break;
      case 'settings':
        await handleSettings(interaction, ctx, lang);
        break;
      case 'help':
        await handleHelp(interaction, ctx, lang);
        break;
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    ctx.logger.error('Slash command execution failed', {
      guildId: interaction.guild.id,
      userId: interaction.user.id,
      subcommand,
      error: message,
    });
    await interaction
      .editReply({
        content: ctx.i18n.t(lang, 'common.unknownError', { message }),
        components: [],
      })
      .catch(() => undefined);
  }
}
