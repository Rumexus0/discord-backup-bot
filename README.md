<div align="center">

<img src="assets/branding/banner.png" alt="Rumexus Backup Bot" width="100%" />

# Rumexus Discord Backup Bot

**Modüler, güvenli ve iki dilli (TR / EN) Discord sunucu yedekleme, geri yükleme ve sunucular arası aktarım botu.**

![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![discord.js](https://img.shields.io/badge/discord.js-v14%20Components%20V2-5865F2?style=flat-square&logo=discord&logoColor=white)
![Database](https://img.shields.io/badge/Database-JSON-003B57?style=flat-square&logo=json&logoColor=white)
![Tests](https://img.shields.io/badge/Tests-28%20Passing-2EA043?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-blue?style=flat-square)

</div>

---

## Öne Çıkan Özellikler

- **Sadece JSON Depolama (Sıfır Native Bağımlılık):**
  - Yedek verileri okunabilir ve taşınabilir JSON + `assets/` dosyalarında tutulur.
  - Meta veriler, sunucu ayarları, zamanlamalar, işlem geçmişi ve audit logları atomik `./storage/database.json` dosyasında (`.tmp` → rename, transaction snapshot/rollback) saklanır.
- **3 Yedekleme Modu & 8 Kategori:**
  - Modlar: `full` (tam), `structure` (yapı), `custom` (seçili kategoriler).
  - Kategoriler: `server`, `roles`, `channels`, `permissions`, `emojis`, `stickers`, `threads`, `assets`.
  - *Mesaj yedekleme sistemi bilinçli olarak kaldırılmıştır.*
- **Modern Arayüz (Components V2 + 12 Özel Emoji):**
  - Tüm yanıtlar ve onay pencereleri `ContainerBuilder`, `TextDisplayBuilder`, `SeparatorBuilder` ve `MessageFlags.IsComponentsV2` kullanır.
  - 12 özel ikon emoji Discord Application Emojis API üzerinden yüklenir ve `getEmoji()` helper'ı ile kullanılır.
- **Slash & Prefix Komut Desteği + Autocomplete:**
  - Türkçe istemcide `/yedek`, İngilizce istemcide `/backup`, prefix ile `.yedek`, `.backup` ve `.yardim`.
  - `yedek_id`, `eski_yedek`, `yeni_yedek` alanlarında otomatik tamamlama (autocomplete).
- **Sunucular Arası Yedek Aktarımı:**
  - `/yedek aktar` / `.yedek aktar` ile doğrulanmış yedekler başka bir sunucuya güvenli şekilde klonlanıp kurulabilir (iki sunucuda da Yönetici/Sahip yetkisi + buton onayı şart).
- **Bütünlük ve Güvenlik:**
  - Staging klasörü → Zod v4 şema doğrulama → SHA-256 checksum & `manifest.json` → atomik taşıma → JSON DB kaydı & rollback.
  - ZIP dışa/içe aktarmada zip-slip (path traversal), symlink, kümülatif zip-bomb limiti ve sahte başlık tespiti.
  - Token redaction, Discord HTTP 429 `retry_after` uyumlu retry mekanizması.
- **Otomatik Yedekleme & Karşılaştırma:** Kalıcı saatlik/günlük/haftalık/özel zamanlama, guild kilidi, eski yedek temizliği ve iki yedek arası fark karşılaştırma.

---

## Komutlar (Slash & Prefix)

| Türkçe (Slash / Prefix) | İngilizce | Açıklama |
|---|---|---|
| `/yedek olustur` · `.yedek olustur` | `/backup create` | Yeni sunucu yedeği alır (canlı ilerleme çubuğu). |
| `/yedek liste` · `.yedek liste` | `/backup list` | Sunucunun yedeklerini listeler. |
| `/yedek bilgi` · `.yedek bilgi <id>` | `/backup info` | Boyut, tarih, kategori ve SHA-256 bütünlük durumunu gösterir. |
| `/yedek yukle` · `.yedek yukle <id>` | `/backup restore` | Onay butonuyla `Birleştir`, `Tam` veya `Seçici` modda geri yükler. |
| `/yedek aktar` · `.yedek aktar <id> <sunucu_id>` | `/backup transfer` | Yedeği doğrudan başka bir sunucuya aktarır ve kurar. |
| `/yedek sil` · `.yedek sil <id>` | `/backup delete` | Onay alarak yedeği kalıcı olarak siler. |
| `/yedek disa_aktar` · `.yedek disa_aktar <id>` | `/backup export` | Yedeği güvenli `.zip` arşivi olarak dışa aktarır. |
| `/yedek ice_aktar` | `/backup import` | Güvenlik kontrolünden geçen `.zip` yedeğini içe aktarır. |
| `/yedek karsilastir` · `.yedek karsilastir` | `/backup compare` | İki yedek arasındaki rol, kanal ve izin farklarını gösterir. |
| `/yedek ayarlar` · `.yedek ayarlar` | `/backup settings` | Dil (`tr`/`en`) ve otomatik yedekleme ayarlarını yönetir. |
| `/yedek yardim` · `.yardim` | `/backup help` | Bot rehberini ve tüm komutları gösterir. |

---

## Hızlı Kurulum

```bash
npm install
cp .env.example .env
```

`.env` dosyasına `DISCORD_TOKEN` ve `CLIENT_ID` girin.

```bash
# TypeScript kontrolü
npm run typecheck

# Derleme (locales ve config JSON dosyalarını dist/ altına kopyalar)
npm run build

# Testler
npm test

# Özel emojileri Discord Developer Portal'a yükle
npm run upload:emojis

# Slash komutlarını Discord'a kaydet
npm run deploy:commands

# Başlat (geliştirme / üretim)
npm run dev
npm start
```

Windows'ta tek tıkla başlatmak için [baslat.bat](baslat.bat) dosyasını çalıştırabilirsiniz.

---

## Discord Developer Portal Ayarları

1. [Discord Developer Portal](https://discord.com/developers/applications) üzerinden uygulama ve bot oluşturun.
2. **Bot → Privileged Gateway Intents** altında **Message Content Intent** ayarını açın (`.` prefix komutları için gereklidir).
3. Kullanılan Gateway Intents: `Guilds`, `GuildMessages`, `MessageContent`, `GuildEmojisAndStickers`.
4. **OAuth2 → URL Generator** bölümünde `bot` ve `applications.commands` seçin.
5. Önerilen izinler: `Administrator` (tam yedekleme, geri yükleme ve sunucular arası aktarım için).

---

## Proje Yapısı

```text
assets/
  branding/             # Bot profil fotoğrafı ve banner
  emojis/               # 12 özel PNG ikon emoji
src/
  backup/categories/    # 8 modüler yedekleme işleyicisi
  commands/backup/      # 11 slash alt komutu + TR/EN yerelleştirme + autocomplete
  commands/prefix.ts    # .yedek / .backup / .yardim prefix komut işleyicisi
  config/               # Ortam değişkenleri, sabitler ve emojis.json
  core/                 # BackupManager, RestoreManager, Scheduler, Validator, Comparator
  database/             # Atomik JSON veritabanı ve repository katmanı
  events/               # clientReady, interactionCreate, messageCreate
  locales/              # tr.json ve en.json
  restore/handlers/     # Bağımlılık sıralı geri yükleme işleyicileri
  scripts/              # deployCommands.ts, uploadEmojis.ts, updateBranding.ts
  services/             # I18n, Permission, Progress, Logging, Validation
  storage/              # JsonStorage, ZipStorage, FileManager
  types/                # Strict TypeScript tipleri
  utils/                # ui.ts (Components V2 + getEmoji), logger.ts, checksums, errors, schemas
tests/                  # 9 test dosyası (28 birim ve entegrasyon testi)
```

---

## Güvenlik Notu

- `.env` ve `storage/` dizinleri `.gitignore` ile sürüm kontrolünden hariç tutulmuştur.
- Kendi botunuzu kurarken `npm run upload:emojis` ile emojileri kendi Discord uygulamanıza yükleyin.
- Bot tokenini hiçbir zaman sohbete, loglara veya Git geçmişine eklemeyin.
- Lisans: [MIT](LICENSE) · Güvenlik bildirimleri: [SECURITY.md](SECURITY.md) · Katkı rehberi: [CONTRIBUTING.md](CONTRIBUTING.md)
