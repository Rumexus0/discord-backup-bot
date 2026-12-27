import type { Client } from 'discord.js';
import { handleBackupInteraction } from '../commands/backup/index.js';
import type { CommandContext } from '../commands/types.js';

export function registerInteractionCreateEvent(
  client: Client,
  ctx: CommandContext,
): void {
  client.on('interactionCreate', (interaction) => {
    if (!interaction.isChatInputCommand()) {
      return;
    }

    if (interaction.commandName === 'backup') {
      void handleBackupInteraction(interaction, ctx);
    }
  });
}
