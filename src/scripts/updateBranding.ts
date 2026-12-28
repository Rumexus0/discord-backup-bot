import fs from 'node:fs';
import path from 'node:path';
import { loadConfig } from '../config/environment.js';

interface BotUserResponse {
  id: string;
  username: string;
  discriminator: string;
  avatar: string | null;
  banner: string | null;
}

async function updateBotBranding(): Promise<void> {
  const config = loadConfig();
  if (!config.discordToken) {
    throw new Error('DISCORD_TOKEN is required in .env');
  }

  const avatarPath = path.resolve('assets/branding/avatar.png');
  const bannerPath = path.resolve('assets/branding/banner.png');

  const avatarBase64 = fs.readFileSync(avatarPath).toString('base64');
  const bannerBase64 = fs.readFileSync(bannerPath).toString('base64');

  const res = await fetch('https://discord.com/api/v10/users/@me', {
    method: 'PATCH',
    headers: {
      Authorization: `Bot ${config.discordToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      avatar: `data:image/png;base64,${avatarBase64}`,
      banner: `data:image/png;base64,${bannerBase64}`,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Discord API error (HTTP ${res.status}): ${text}`);
  }

  const user = (await res.json()) as BotUserResponse;
  console.log(`Updated ${user.username}#${user.discriminator} (${user.id})`);
  console.log(`Avatar hash: ${user.avatar ?? 'none'}`);
  console.log(`Banner hash: ${user.banner ?? 'none'}`);
}

updateBotBranding().catch((err) => {
  console.error('Branding update failed:', err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
