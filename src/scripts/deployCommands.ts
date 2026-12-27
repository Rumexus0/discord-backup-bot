import { REST, Routes } from 'discord.js';
import { buildBackupCommand } from '../commands/backup/index.js';
import { loadConfig } from '../config/environment.js';
import { I18nService } from '../services/I18nService.js';
import { createLogger } from '../utils/logger.js';

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger({ level: config.logLevel, logDir: config.logPath });

  if (!config.discordToken || !config.clientId) {
    logger.error('DISCORD_TOKEN and CLIENT_ID must be set in .env before deploying commands.');
    process.exitCode = 1;
    return;
  }

  const i18n = new I18nService(config.defaultLanguage);
  const commands = [buildBackupCommand(i18n).toJSON()];
  const rest = new REST({ version: '10' }).setToken(config.discordToken);

  if (config.guildId) {
    await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), {
      body: commands,
    });
    logger.info(
      { guildId: config.guildId, count: commands.length },
      'Deployed slash commands to guild',
    );
  } else {
    await rest.put(Routes.applicationCommands(config.clientId), {
      body: commands,
    });
    logger.info({ count: commands.length }, 'Deployed slash commands globally');
  }
}

main().catch((err) => {
  console.error('Failed to deploy commands:', err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
