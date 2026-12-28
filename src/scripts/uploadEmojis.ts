import fs from 'node:fs';
import path from 'node:path';
import { loadConfig } from '../config/environment.js';

interface DiscordEmojiResponse {
  id: string;
  name: string;
  animated?: boolean;
}

interface DiscordEmojiListResponse {
  items: DiscordEmojiResponse[];
}

async function uploadApplicationEmojis(): Promise<void> {
  const config = loadConfig();
  if (!config.discordToken || !config.clientId) {
    throw new Error('DISCORD_TOKEN and CLIENT_ID are required in .env');
  }

  const emojiDir = path.resolve('assets/emojis');
  const outPath = path.resolve('src/config/emojis.json');
  const files = fs.readdirSync(emojiDir).filter((f) => f.endsWith('.png')).sort();

  const headers = {
    Authorization: `Bot ${config.discordToken}`,
    'Content-Type': 'application/json',
  };

  const baseUrl = `https://discord.com/api/v10/applications/${config.clientId}/emojis`;
  const existingRes = await fetch(baseUrl, { headers });
  if (!existingRes.ok) {
    const text = await existingRes.text();
    throw new Error(`Failed to list application emojis (HTTP ${existingRes.status}): ${text}`);
  }
  const existingData = (await existingRes.json()) as DiscordEmojiListResponse;
  const existingByName = new Map<string, DiscordEmojiResponse>();
  for (const item of existingData.items ?? []) {
    existingByName.set(item.name, item);
  }

  const mapping: Record<string, string> = {};

  for (const file of files) {
    const name = path.basename(file, '.png');
    const existing = existingByName.get(name);
    if (existing) {
      mapping[name] = `<${existing.animated ? 'a' : ''}:${existing.name}:${existing.id}>`;
      console.log(`Already exists: ${name} -> ${existing.id}`);
      continue;
    }

    const buffer = fs.readFileSync(path.join(emojiDir, file));
    const dataUri = `data:image/png;base64,${buffer.toString('base64')}`;

    const res = await fetch(baseUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name, image: dataUri }),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Failed to upload ${name} (HTTP ${res.status}): ${text}`);
    }

    const created = (await res.json()) as DiscordEmojiResponse;
    mapping[name] = `<${created.animated ? 'a' : ''}:${created.name}:${created.id}>`;
    console.log(`Uploaded: ${name} -> ${created.id}`);
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(mapping, null, 2)}\n`, 'utf-8');
  console.log(`Saved ${Object.keys(mapping).length} emojis to ${outPath}`);
}

uploadApplicationEmojis().catch((err) => {
  console.error('Emoji upload failed:', err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
