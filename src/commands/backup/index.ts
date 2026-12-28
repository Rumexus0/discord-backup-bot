import {
  ChannelType,
  MessageFlags,
  SlashCommandBuilder,
  type AutocompleteInteraction,
  type ChatInputCommandInteraction,
  type GuildMember,
} from 'discord.js';
import type { BackupAction } from '../../services/PermissionService.js';
import type { I18nService } from '../../services/I18nService.js';
import { buildNoticeCard, v2Reply } from '../../utils/ui.js';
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
import { handleTransfer } from './transfer.js';

export function buildBackupCommand(i18n: I18nService): SlashCommandBuilder {
  const builder = new SlashCommandBuilder()
    .setName('backup')
    .setNameLocalizations({ tr: 'yedek' })
    .setDescription(i18n.t('en', 'commands.backup.description'))
    .setDescriptionLocalizations({ tr: 'Sunucu yedekleme, geri yükleme ve yönetim komutları' })
    .setDMPermission(false);

  builder.addSubcommand((sub) =>
    sub
      .setName('create')
      .setNameLocalizations({ tr: 'olustur' })
      .setDescription(i18n.t('en', 'commands.create.description'))
      .setDescriptionLocalizations({ tr: 'Sunucunun yeni bir yedeğini alır (roller, kanallar, izinler, emojiler)' })
      .addStringOption((opt) =>
        opt
          .setName('name')
          .setNameLocalizations({ tr: 'ad' })
          .setDescription(i18n.t('en', 'commands.create.optName'))
          .setDescriptionLocalizations({ tr: 'Yedek için hatırlatıcı bir isim (ör. guncelleme-oncesi)' })
          .setMaxLength(100),
      )
      .addStringOption((opt) =>
        opt
          .setName('type')
          .setNameLocalizations({ tr: 'tur' })
          .setDescription(i18n.t('en', 'commands.create.optType'))
          .setDescriptionLocalizations({ tr: 'Hangi kapsamda yedek alınacağı' })
          .addChoices(
            { name: 'Full', name_localizations: { tr: 'Tam Yedek (Her şey)' }, value: 'full' },
            { name: 'Structure', name_localizations: { tr: 'Yapı Yedeği (Roller + Kanallar + İzinler)' }, value: 'structure' },
            { name: 'Custom', name_localizations: { tr: 'Özel (Kategorileri kendin seç)' }, value: 'custom' },
          ),
      )
      .addStringOption((opt) =>
        opt
          .setName('categories')
          .setNameLocalizations({ tr: 'kategoriler' })
          .setDescription(i18n.t('en', 'commands.create.optCategories'))
          .setDescriptionLocalizations({
            tr: 'Özel tür için: server,roles,channels,permissions,emojis,stickers,threads,assets',
          }),
      ),
  );

  builder.addSubcommand((sub) =>
    sub
      .setName('list')
      .setNameLocalizations({ tr: 'liste' })
      .setDescription(i18n.t('en', 'commands.list.description'))
      .setDescriptionLocalizations({ tr: 'Bu sunucuda alınan tüm yedekleri listeler' }),
  );

  builder.addSubcommand((sub) =>
    sub
      .setName('info')
      .setNameLocalizations({ tr: 'bilgi' })
      .setDescription(i18n.t('en', 'commands.info.description'))
      .setDescriptionLocalizations({ tr: 'Seçilen yedeğin boyut, tarih ve bütünlük detaylarını gösterir' })
      .addStringOption((opt) =>
        opt
          .setName('backup_id')
          .setNameLocalizations({ tr: 'yedek_id' })
          .setDescription(i18n.t('en', 'commands.info.optBackupId'))
          .setDescriptionLocalizations({ tr: 'Listeden bir yedek seçin' })
          .setAutocomplete(true)
          .setRequired(true),
      ),
  );

  builder.addSubcommand((sub) =>
    sub
      .setName('restore')
      .setNameLocalizations({ tr: 'yukle' })
      .setDescription(i18n.t('en', 'commands.restore.description'))
      .setDescriptionLocalizations({ tr: 'Seçilen yedeği sunucuya geri yükler (silinen kanal/rol kurtarır)' })
      .addStringOption((opt) =>
        opt
          .setName('backup_id')
          .setNameLocalizations({ tr: 'yedek_id' })
          .setDescription(i18n.t('en', 'commands.restore.optBackupId'))
          .setDescriptionLocalizations({ tr: 'Geri yüklenecek yedeği listeden seçin' })
          .setAutocomplete(true)
          .setRequired(true),
      )
      .addStringOption((opt) =>
        opt
          .setName('mode')
          .setNameLocalizations({ tr: 'mod' })
          .setDescription(i18n.t('en', 'commands.restore.optMode'))
          .setDescriptionLocalizations({ tr: 'Geri yükleme modu (Güvenli kurtarma için Birleştir önerilir)' })
          .setRequired(true)
          .addChoices(
            { name: 'Merge', name_localizations: { tr: 'Birleştir (Sadece eksikleri geri getir)' }, value: 'merge' },
            { name: 'Full', name_localizations: { tr: 'Tam Geri Yükle (Fazlalıkları siler!)' }, value: 'full' },
            { name: 'Selective', name_localizations: { tr: 'Seçici (Sadece seçilen kategoriler)' }, value: 'selective' },
          ),
      )
      .addStringOption((opt) =>
        opt
          .setName('categories')
          .setNameLocalizations({ tr: 'kategoriler' })
          .setDescription(i18n.t('en', 'commands.restore.optCategories'))
          .setDescriptionLocalizations({
            tr: 'Seçici mod için: server,roles,channels,permissions,emojis,stickers,threads,assets',
          }),
      ),
  );

  builder.addSubcommand((sub) =>
    sub
      .setName('transfer')
      .setNameLocalizations({ tr: 'aktar' })
      .setDescription('Transfer and restore a backup directly to another server')
      .setDescriptionLocalizations({ tr: 'Bu sunucudaki bir yedeği başka bir sunucuya aktarır ve kurar' })
      .addStringOption((opt) =>
        opt
          .setName('backup_id')
          .setNameLocalizations({ tr: 'yedek_id' })
          .setDescription('Select backup to transfer')
          .setDescriptionLocalizations({ tr: 'Aktarılacak yedeği listeden seçin' })
          .setAutocomplete(true)
          .setRequired(true),
      )
      .addStringOption((opt) =>
        opt
          .setName('target_guild_id')
          .setNameLocalizations({ tr: 'hedef_sunucu_id' })
          .setDescription('Target Discord server ID (bot and you must have Admin there)')
          .setDescriptionLocalizations({ tr: 'Hedef sunucu ID (bot ekli ve sende Yönetici yetkisi olmalı)' })
          .setRequired(true),
      )
      .addStringOption((opt) =>
        opt
          .setName('mode')
          .setNameLocalizations({ tr: 'mod' })
          .setDescription('Restore mode on target server')
          .setDescriptionLocalizations({ tr: 'Hedef sunucuda geri yükleme modu' })
          .addChoices(
            { name: 'Merge', name_localizations: { tr: 'Birleştir (Eksikleri ekle)' }, value: 'merge' },
            { name: 'Full', name_localizations: { tr: 'Tam Geri Yükle (Fazlalıkları siler!)' }, value: 'full' },
            { name: 'Selective', name_localizations: { tr: 'Seçici (Kategori seç)' }, value: 'selective' },
          ),
      )
      .addStringOption((opt) =>
        opt
          .setName('categories')
          .setNameLocalizations({ tr: 'kategoriler' })
          .setDescription('Categories for selective mode')
          .setDescriptionLocalizations({
            tr: 'Seçici mod için: server,roles,channels,permissions,emojis,stickers,threads,assets',
          }),
      ),
  );

  builder.addSubcommand((sub) =>
    sub
      .setName('delete')
      .setNameLocalizations({ tr: 'sil' })
      .setDescription(i18n.t('en', 'commands.delete.description'))
      .setDescriptionLocalizations({ tr: 'Seçilen yedeği kalıcı olarak siler (onay ister)' })
      .addStringOption((opt) =>
        opt
          .setName('backup_id')
          .setNameLocalizations({ tr: 'yedek_id' })
          .setDescription(i18n.t('en', 'commands.delete.optBackupId'))
          .setDescriptionLocalizations({ tr: 'Silinecek yedeği listeden seçin' })
          .setAutocomplete(true)
          .setRequired(true),
      ),
  );

  builder.addSubcommand((sub) =>
    sub
      .setName('export')
      .setNameLocalizations({ tr: 'disa_aktar' })
      .setDescription(i18n.t('en', 'commands.export.description'))
      .setDescriptionLocalizations({ tr: 'Yedeği ZIP dosyası olarak indirilebilir şekilde dışa aktarır' })
      .addStringOption((opt) =>
        opt
          .setName('backup_id')
          .setNameLocalizations({ tr: 'yedek_id' })
          .setDescription(i18n.t('en', 'commands.export.optBackupId'))
          .setDescriptionLocalizations({ tr: 'Dışa aktarılacak yedeği listeden seçin' })
          .setAutocomplete(true)
          .setRequired(true),
      ),
  );

  builder.addSubcommand((sub) =>
    sub
      .setName('import')
      .setNameLocalizations({ tr: 'ice_aktar' })
      .setDescription(i18n.t('en', 'commands.import.description'))
      .setDescriptionLocalizations({ tr: 'Önceden dışa aktarılan ZIP yedeğini güvenlik kontrolüyle ekler' })
      .addAttachmentOption((opt) =>
        opt
          .setName('file')
          .setNameLocalizations({ tr: 'dosya' })
          .setDescription(i18n.t('en', 'commands.import.optFile'))
          .setDescriptionLocalizations({ tr: 'Yüklenecek .zip yedek dosyası' })
          .setRequired(true),
      )
      .addStringOption((opt) =>
        opt
          .setName('name')
          .setNameLocalizations({ tr: 'ad' })
          .setDescription(i18n.t('en', 'commands.import.optName'))
          .setDescriptionLocalizations({ tr: 'İçe aktarılan yedek için isim' })
          .setMaxLength(100),
      ),
  );

  builder.addSubcommand((sub) =>
    sub
      .setName('compare')
      .setNameLocalizations({ tr: 'karsilastir' })
      .setDescription(i18n.t('en', 'commands.compare.description'))
      .setDescriptionLocalizations({ tr: 'İki yedek arasındaki rol, kanal ve izin farklarını gösterir' })
      .addStringOption((opt) =>
        opt
          .setName('left_backup_id')
          .setNameLocalizations({ tr: 'eski_yedek' })
          .setDescription(i18n.t('en', 'commands.compare.optLeft'))
          .setDescriptionLocalizations({ tr: 'İlk (eski) yedeği listeden seçin' })
          .setAutocomplete(true)
          .setRequired(true),
      )
      .addStringOption((opt) =>
        opt
          .setName('right_backup_id')
          .setNameLocalizations({ tr: 'yeni_yedek' })
          .setDescription(i18n.t('en', 'commands.compare.optRight'))
          .setDescriptionLocalizations({ tr: 'İkinci (yeni) yedeği listeden seçin' })
          .setAutocomplete(true)
          .setRequired(true),
      ),
  );

  builder.addSubcommand((sub) =>
    sub
      .setName('settings')
      .setNameLocalizations({ tr: 'ayarlar' })
      .setDescription(i18n.t('en', 'commands.settings.description'))
      .setDescriptionLocalizations({ tr: 'Dil ve otomatik yedekleme ayarlarını görüntüler veya değiştirir' })
      .addStringOption((opt) =>
        opt
          .setName('language')
          .setNameLocalizations({ tr: 'dil' })
          .setDescription(i18n.t('en', 'commands.settings.optLanguage'))
          .setDescriptionLocalizations({ tr: 'Sunucunun varsayılan bot dili' })
          .addChoices(
            { name: 'Türkçe (tr)', value: 'tr' },
            { name: 'English (en)', value: 'en' },
          ),
      )
      .addBooleanOption((opt) =>
        opt
          .setName('auto_enabled')
          .setNameLocalizations({ tr: 'oto_yedek' })
          .setDescription(i18n.t('en', 'commands.settings.optAutoEnabled'))
          .setDescriptionLocalizations({ tr: 'Otomatik yedekleme açık/kapalı' }),
      )
      .addStringOption((opt) =>
        opt
          .setName('frequency')
          .setNameLocalizations({ tr: 'siklik' })
          .setDescription(i18n.t('en', 'commands.settings.optFrequency'))
          .setDescriptionLocalizations({ tr: 'Otomatik yedek alma sıklığı' })
          .addChoices(
            { name: 'Hourly', name_localizations: { tr: 'Saatlik' }, value: 'hourly' },
            { name: 'Daily', name_localizations: { tr: 'Günlük' }, value: 'daily' },
            { name: 'Weekly', name_localizations: { tr: 'Haftalık' }, value: 'weekly' },
            { name: 'Custom', name_localizations: { tr: 'Özel (dk)' }, value: 'custom' },
          ),
      )
      .addIntegerOption((opt) =>
        opt
          .setName('interval_minutes')
          .setNameLocalizations({ tr: 'aralik_dakika' })
          .setDescription(i18n.t('en', 'commands.settings.optIntervalMinutes'))
          .setDescriptionLocalizations({ tr: 'Özel sıklık için dakika (min 15)' })
          .setMinValue(15)
          .setMaxValue(43200),
      )
      .addIntegerOption((opt) =>
        opt
          .setName('max_auto_backups')
          .setNameLocalizations({ tr: 'maks_oto_yedek' })
          .setDescription(i18n.t('en', 'commands.settings.optMaxAutoBackups'))
          .setDescriptionLocalizations({ tr: 'Saklanacak en fazla otomatik yedek sayısı' })
          .setMinValue(1)
          .setMaxValue(50),
      )
      .addChannelOption((opt) =>
        opt
          .setName('notification_channel')
          .setNameLocalizations({ tr: 'bildirim_kanali' })
          .setDescription(i18n.t('en', 'commands.settings.optNotificationChannel'))
          .setDescriptionLocalizations({ tr: 'Otomatik yedek hata bildirimi kanalı' })
          .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement),
      ),
  );

  builder.addSubcommand((sub) =>
    sub
      .setName('help')
      .setNameLocalizations({ tr: 'yardim' })
      .setDescription(i18n.t('en', 'commands.help.description'))
      .setDescriptionLocalizations({ tr: 'Botun ne yaptığını ve tüm komutları anlatır' }),
  );

  return builder;
}

export async function handleBackupAutocomplete(
  interaction: AutocompleteInteraction,
  ctx: CommandContext,
): Promise<void> {
  if (!interaction.guildId) {
    await interaction.respond([]);
    return;
  }

  const focused = interaction.options.getFocused().toLowerCase();
  const backups = ctx.backupRepo.listByGuild(interaction.guildId, 25);
  const filtered = backups
    .filter((b) => b.id.toLowerCase().includes(focused) || b.name.toLowerCase().includes(focused))
    .slice(0, 25)
    .map((b) => ({
      name: `${b.name} (${b.id})`.slice(0, 100),
      value: b.id,
    }));

  await interaction.respond(filtered);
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
      subcommand === 'restore' ||
      subcommand === 'transfer' ||
      subcommand === 'delete' ||
      subcommand === 'settings' ||
      subcommand === 'import'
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
      case 'transfer':
        await handleTransfer(interaction, ctx, lang);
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
      .editReply(
        v2Reply(
          buildNoticeCard(
            'error',
            ctx.i18n.t(lang, 'common.errors'),
            ctx.i18n.t(lang, 'common.unknownError', { message }),
          ),
        ),
      )
      .catch(() => undefined);
  }
}
