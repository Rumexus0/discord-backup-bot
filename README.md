<div align="center">

# Rumexus Discord Backup Bot

**Modüler, güvenli ve iki dilli (TR / EN) Discord sunucu yedekleme ve geri yükleme sistemi.**

![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![discord.js](https://img.shields.io/badge/discord.js-v14-5865F2?style=flat-square&logo=discord&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-JSON-003B57?style=flat-square&logo=sqlite&logoColor=white)
![Tests](https://img.shields.io/badge/Tests-28%20Passing-2EA043?style=flat-square)
![Visibility](https://img.shields.io/badge/Repo-Private-red?style=flat-square)

</div>

---

## Öne Çıkan Özellikler

- **3 Yedekleme Modu:** `full` (tam), `structure` (yapı) ve genişletilebilir `custom` (seçili kategoriler).
- **9 Modüler Kategori:** `server`, `roles`, `channels`, `permissions`, `emojis`, `stickers`, `messages`, `threads`, `assets`.
- **Çift Katmanlı Depolama (SQLite + JSON):**
  - Gerçek veriler okunabilir ve taşınabilir JSON + `assets/` dosyalarında tutulur.
  - Meta veriler, sunucu ayarları, zamanlamalar, işlem geçmişi ve audit logları SQLite veritabanında saklanır.
- **Akıllı Geri Yükleme (`merge`, `full`, `selective`):**
  - Bağımlılık sırasına göre güvenli geri yükleme (önce roller, sonra kategoriler/kanallar, izinler, emojiler/stickerlar, threadler ve mesajlar).
  - `merge` modunda mesajlar mevcut kanallara spamlenmez; yalnızca silinip yeniden oluşturulan kanala geri yüklenir.
  - Geçici webhook üzerinden yazar adıyla temiz mesaj aktarımı ve `EmbedBuilder` ile bot embedlerinin yeniden oluşturulması (yetki yoksa temiz fallback).
  - `full` modda silme öncesi iki aşamalı buton onayı.
- **Bütünlük ve Güvenlik:**
  - Geçici staging → Zod v4 şema doğrulama → SHA-256 checksum & `manifest.json` → atomik taşıma → SQLite transaction & hata rollback.
  - ZIP dışa/içe aktarmada zip-slip (path traversal), symlink, kümülatif zip-bomb limiti ve sahte başlık tespiti.
  - Token redaction, Discord HTTP 429 `retry_after` uyumlu retry mekanizması ve rol/izin tabanlı yetkilendirme.
- **Otomatik Yedekleme & Karşılaştırma:** SQLite üzerinde kalıcı saatlik/günlük/haftalık/özel zamanlama, guild kilidi, eski yedek temizliği ve iki yedek arası fark karşılaştırma.
- **Tam Türkçe & İngilizce Desteği:** Merkezi `src/locales/tr.json` ve `src/locales/en.json` dosyaları ile Discord slash komut/parametre/seçenek yerelleştirmesi.

---

## Mimari

```mermaid
flowchart LR
    U[Discord Slash Komutu] --> C[Command Router / Permissions]
    C --> BM[BackupManager]
    C --> RM[RestoreManager]
    C --> BS[BackupScheduler]

    BM --> ST[Staging + Zod + SHA-256]
    ST --> FS[(JSON + Assets + ZIP)]
    ST --> DB[(SQLite Metadata & Audit)]

    RM --> V[BackupValidator]
    V --> FS
    V --> DB
    RM --> RH[Restore Handlers: Roles → Channels → Overwrites → Messages]
    RH --> D[Discord API / Temp Webhook]
```

---

## Slash Komutları

Türkçe Discord istemcisinde **`/yedek`**, İngilizce istemcide **`/backup`** olarak görünür:

| Türkçe | İngilizce | Açıklama |
|---|---|---|
| `/yedek olustur` | `/backup create` | Yeni sunucu yedeği oluşturur (`Tam Yedek`, `Yapı Yedeği`, `Özel Yedek`). |
| `/yedek liste` | `/backup list` | Sunucunun mevcut yedeklerini listeler. |
| `/yedek bilgi` | `/backup info` | Yedeğin detaylarını, boyutunu ve SHA-256 bütünlük durumunu gösterir. |
| `/yedek yukle` | `/backup restore` | Yedeği doğrular, onay ister ve `Birleştir`, `Tam` veya `Seçici` modda geri yükler. |
| `/yedek sil` | `/backup delete` | Onay alarak yedeği kalıcı olarak siler. |
| `/yedek disa_aktar` | `/backup export` | Yedeği güvenli ZIP arşivi olarak dışa aktarır. |
| `/yedek ice_aktar` | `/backup import` | Güvenlik kontrolünden geçen ZIP yedeğini içe aktarır. |
| `/yedek karsilastir` | `/backup compare` | İki yedek arasındaki rol, kanal, izin ve emoji farklarını gösterir. |
| `/yedek ayarlar` | `/backup settings` | Dil (`tr`/`en`), mesaj limiti ve otomatik yedekleme ayarlarını yönetir. |
| `/yedek yardim` | `/backup help` | Komut açıklamalarını ve Discord API sınırlarını gösterir. |

---

## Hızlı Kurulum

```bash
npm install
cp .env.example .env
```

`.env` dosyasına `DISCORD_TOKEN` ve `CLIENT_ID` değerlerini girin.

```bash
# TypeScript kontrolü
npm run typecheck

# Derleme (locale JSON dosyalarını da dist/locales/ içine kopyalar)
npm run build

# Testler
npm test

# Slash komutlarını Discord'a kaydet
npm run deploy:commands

# Başlat (geliştirme / üretim)
npm run dev
npm start
```

Windows'ta tek tıkla başlatmak için [baslat.bat](baslat.bat) dosyasını çalıştırabilirsiniz.

---

## Ortam Değişkenleri

| Değişken | Açıklama | Varsayılan |
|---|---|---|
| `DISCORD_TOKEN` | Discord bot tokeni (`.gitignore` içinde, asla loglanmaz) | — |
| `CLIENT_ID` | Discord Application / Client ID | — |
| `GUILD_ID` | İsteğe bağlı; komutları tek sunucuya anlık kaydetmek için | — |
| `DEFAULT_LANGUAGE` | Varsayılan dil (`tr` veya `en`) | `tr` |
| `DATABASE_PATH` | SQLite veritabanı yolu | `./storage/database.sqlite` |
| `BACKUP_PATH` | Yedeklerin saklandığı dizin | `./storage/backups` |
| `EXPORT_PATH` | ZIP export dizini | `./storage/exports` |
| `TEMP_PATH` | Geçici staging dizini | `./storage/temp` |
| `LOG_PATH` | Log dosyalarının dizini | `./storage/logs` |
| `LOG_LEVEL` | `debug` \| `info` \| `warn` \| `error` | `info` |
| `MAX_MESSAGE_LIMIT` | Kanal başına varsayılan mesaj yedekleme sınırı | `100` |
| `MAX_ZIP_SIZE_MB` | Maksimum içe aktarılabilir ZIP boyutu | `100` |
| `MAX_UNCOMPRESSED_SIZE_MB` | Maksimum açılmış ZIP boyutu (zip-bomb koruması) | `250` |
| `MAX_ZIP_ENTRIES` | ZIP içerisindeki maksimum dosya sayısı | `5000` |
| `MAX_ASSET_SIZE_MB` | İndirilecek maksimum görsel dosya boyutu | `10` |
| `OWNER_IDS` | İsteğe bağlı; virgülle ayrılmış bot sahibi Discord ID'leri | — |

---

## Discord Developer Portal Ayarları

1. [Discord Developer Portal](https://discord.com/developers/applications) üzerinden bir uygulama ve bot oluşturun.
2. **Bot → Privileged Gateway Intents** altında **Message Content Intent** ayarını açın.
3. Kodda kullanılan Gateway Intents: `Guilds`, `GuildMessages`, `MessageContent`, `GuildEmojisAndStickers`.
4. **OAuth2 → URL Generator** bölümünde `bot` ve `applications.commands` seçin.
5. Önerilen izinler: `Administrator` (tam yedek/geri yükleme için) veya en az `Manage Guild`, `Manage Roles`, `Manage Channels`, `Manage Webhooks`, `Manage Guild Expressions`, `Manage Threads`, `View Channels`, `Read Message History`, `Send Messages`, `Embed Links`, `Attach Files`.

---

## Proje Yapısı

```text
src/
  backup/categories/    # 9 modüler yedekleme işleyicisi
  commands/backup/      # 10 slash alt komutu + TR/EN yerelleştirme
  config/               # Ortam değişkenleri ve sabitler
  core/                 # BackupManager, RestoreManager, Scheduler, Validator, Comparator
  database/             # SQLite istemcisi, migration ve repository katmanı
  events/               # ready ve interactionCreate dinleyicileri
  locales/              # tr.json ve en.json (150/150 anahtar)
  restore/handlers/     # Bağımlılık sıralı geri yükleme işleyicileri
  scripts/              # deployCommands.ts
  services/             # I18n, Permission, Progress, Logging, Validation
  storage/              # JsonStorage, ZipStorage, FileManager
  types/                # Strict TypeScript tipleri
  utils/                # Checksum, hata sınıfları, retry/helper, Zod şemaları
tests/                  # 9 test dosyası (28 birim ve entegrasyon testi)
```

---

## Bilinen Discord API Kısıtlamaları

- Orijinal mesaj ID'leri ve geçmiş gönderim tarihleri Discord API tarafından korunamaz.
- Mesajlar bot veya geçici webhook tarafından yazar bilgisiyle yeniden gönderilir.
- Entegrasyon/bot tarafından yönetilen (`managed`) roller ve bot rolünün üstündeki roller düzenlenemez veya sıralanamaz.
- Botun erişim izni olmayan kanallar ve arşivlenmiş thread'ler ayrı çekilmediği için yedeklenemeyebilir.
- Özel davet URL'si (vanity URL), boost seviyesi, webhook tokenleri ve entegrasyon sırları yedeklenmez.

---

## Güvenlik Notu

- `.env` ve `storage/` dizinleri `.gitignore` ile sürüm kontrolünden hariç tutulmuştur.
- Bot tokenini hiçbir zaman sohbete, loglara veya Git geçmişine eklemeyin.
