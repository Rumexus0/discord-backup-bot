import type { ChatInputCommandInteraction, ContainerBuilder } from 'discord.js';
import { EMBED_COLORS, type SupportedLanguage } from '../../config/constants.js';
import { buildV2Card, formatUtcNow, getEmoji, v2Reply } from '../../utils/ui.js';
import type { CommandContext } from '../types.js';

export function buildHelpCard(lang: SupportedLanguage): ContainerBuilder {
  if (lang === 'en') {
    return buildV2Card({
      accentColor: EMBED_COLORS.PRIMARY,
      title: `${getEmoji('shield')} Rumexus Backup — Guide & Commands`,
      subtitle:
        'A modular, secure Discord server backup & restore bot powered by **JSON + SHA-256 integrity checks**.\nIt protects your server settings, roles, channels, categories, permissions, emojis, stickers, active threads, and visual assets (no message backup).',
      sections: [
        {
          heading: `${getEmoji('info')} What Can It Do?`,
          body: [
            `${getEmoji('ok')} Creates **full**, **structure**, or **custom** category backups.`,
            `${getEmoji('ok')} Restores deleted roles/channels safely with **merge**, **selective**, or **full** mode.`,
            `${getEmoji('ok')} Verifies every backup with **SHA-256** checksums and supports safe **ZIP export/import**.`,
            `${getEmoji('ok')} Supports **automatic scheduled backups** (hourly / daily / weekly / custom).`,
          ].join('\n'),
        },
        {
          heading: `${getEmoji('gear')} All Commands (Slash & Prefix)`,
          body: [
            `${getEmoji('save')} \`/backup create\` · \`.backup create [name] [full|structure|custom]\`\nCreates a new server backup with live progress.`,
            `${getEmoji('info')} \`/backup list\` · \`.backup list\`\nLists all backups saved for this server.`,
            `${getEmoji('shield')} \`/backup info\` · \`.backup info <id>\`\nShows size, date, categories, and SHA-256 integrity status.`,
            `${getEmoji('restore')} \`/backup restore\` · \`.backup restore <id> <merge|full|selective>\`\nRestores a verified backup after button confirmation.`,
            `${getEmoji('diff')} \`/backup transfer\` · \`.backup transfer <id> <target_guild_id> [merge|full|selective]\`\nTransfers and restores a backup directly to another server (Admin required on both).`,
            `${getEmoji('trash')} \`/backup delete\` · \`.backup delete <id>\`\nPermanently deletes a backup after button confirmation.`,
            `${getEmoji('zip')} \`/backup export\` · \`.backup export <id>\`\nExports a backup as a downloadable ZIP archive.`,
            `${getEmoji('zip')} \`/backup import\`\nImports a validated ZIP backup (zip-slip & zip-bomb protected).`,
            `${getEmoji('diff')} \`/backup compare\` · \`.backup compare <old_id> <new_id>\`\nShows added, removed, and changed items between two backups.`,
            `${getEmoji('gear')} \`/backup settings\` · \`.backup settings [lang tr|en] [auto on|off] [freq hourly|daily|weekly]\`\nConfigures language and automatic backup schedule.`,
            `${getEmoji('info')} \`/backup help\` · \`.help\` / \`.yardim\`\nDisplays this guide.`,
          ].join('\n\n'),
        },
        {
          heading: `${getEmoji('warn')} Security & Discord API Limits`,
          body: [
            `• Admin/Owner permission is required for \`restore\`, \`delete\`, \`import\`, and \`settings\`.`,
            `• Managed bot/integration roles and roles above the bot cannot be edited or recreated.`,
            `• Message history backup is intentionally disabled.`,
          ].join('\n'),
        },
      ],
      footer: `Prefix: .  •  Slash: /backup  •  ${formatUtcNow()}`,
    });
  }

  return buildV2Card({
    accentColor: EMBED_COLORS.PRIMARY,
    title: `${getEmoji('shield')} Rumexus Backup — Yardım ve Komutlar`,
    subtitle:
      'Sunucunu güvenle yedekleyen ve gerektiğinde geri yükleyen **JSON + SHA-256 doğrulamalı** Discord yedekleme botu.\n**Neleri yedekler:** Sunucu ayarları, roller, kanallar, kategoriler, izinler, emojiler, stickerlar, aktif threadler ve görseller (ikon/banner/splash). *Mesaj yedekleme kapalıdır.*',
    sections: [
      {
        heading: `${getEmoji('info')} Bot Ne İşe Yarar?`,
        body: [
          `${getEmoji('ok')} **Tam**, **Yapı** veya **Özel** kategorilerde anlık yedek alır.`,
          `${getEmoji('ok')} Silinen kanal/rol olursa **Birleştir** moduyla mevcutlara dokunmadan geri getirir.`,
          `${getEmoji('ok')} Her yedeği **SHA-256** ile doğrular, **ZIP** olarak dışa/içe aktarır ve karşılaştırır.`,
          `${getEmoji('ok')} Saatlik / günlük / haftalık / özel **otomatik yedekleme** yapar.`,
        ].join('\n'),
      },
      {
        heading: `${getEmoji('gear')} Tüm Komutlar (Slash & Prefix)`,
        body: [
          `${getEmoji('save')} \`/yedek olustur\` · \`.yedek olustur [ad] [tam|yapi|ozel] [kategoriler]\`\nSunucunun yeni bir yedeğini alır ve canlı ilerleme çubuğu gösterir.`,
          `${getEmoji('info')} \`/yedek liste\` · \`.yedek liste\`\nBu sunucuda alınan tüm yedekleri boyut ve tarihle listeler.`,
          `${getEmoji('shield')} \`/yedek bilgi\` · \`.yedek bilgi <id>\`\nSeçilen yedeğin detaylarını ve SHA-256 bütünlük durumunu gösterir.`,
          `${getEmoji('restore')} \`/yedek yukle\` · \`.yedek yukle <id> [birlestir|tam|secici] [kategoriler]\`\nYedeği onay butonuyla geri yükler (eksikleri güvenle getirir).`,
          `${getEmoji('diff')} \`/yedek aktar\` · \`.yedek aktar <id> <hedef_sunucu_id> [birlestir|tam|secici]\`\nYedeği doğrudan başka bir sunucuya aktarır ve kurar (iki sunucuda da Yönetici şart).`,
          `${getEmoji('trash')} \`/yedek sil\` · \`.yedek sil <id>\`\nSeçilen yedeği buton onayıyla kalıcı olarak siler.`,
          `${getEmoji('zip')} \`/yedek disa_aktar\` · \`.yedek disa_aktar <id>\`\nYedeği indirilebilir \`.zip\` dosyası olarak gönderir.`,
          `${getEmoji('zip')} \`/yedek ice_aktar\`\nDışa aktarılan \`.zip\` yedeğini güvenlik kontrolünden geçirip ekler.`,
          `${getEmoji('diff')} \`/yedek karsilastir\` · \`.yedek karsilastir <eski_id> <yeni_id>\`\nİki yedek arasındaki eklenen, silinen ve değişen öğeleri gösterir.`,
          `${getEmoji('gear')} \`/yedek ayarlar\` · \`.yedek ayarlar [dil tr|en] [oto acik|kapali] [siklik saatlik|gunluk|haftalik]\`\nSunucu dilini ve otomatik yedekleme zamanlamasını ayarlar.`,
          `${getEmoji('info')} \`/yedek yardim\` · \`.yardim\`\nBu modern yardım kartını ve komut rehberini gösterir.`,
        ].join('\n\n'),
      },
      {
        heading: `${getEmoji('warn')} Güvenlik & Kısıtlamalar`,
        body: [
          `• \`yukle\`, \`sil\`, \`ice_aktar\` ve \`ayarlar\` komutları **Yönetici / Sunucu Sahibi** yetkisi ister.`,
          `• Entegrasyon/bot (` + '`managed`' + `) rolleri ve bot rolünün üstündeki roller düzenlenemez.`,
          `• Mesaj yedekleme sistemi kaldırıldığı için sadece sunucu yapısı ve görseller yedeklenir.`,
        ].join('\n'),
      },
    ],
    footer: `Prefix: .  •  Slash: /yedek  •  ${formatUtcNow()}`,
  });
}

export async function handleHelp(
  interaction: ChatInputCommandInteraction,
  _ctx: CommandContext,
  lang: SupportedLanguage,
): Promise<void> {
  await interaction.editReply(v2Reply(buildHelpCard(lang)));
}
