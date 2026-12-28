import type { Client } from 'discord.js';
import {
  handleBackupAutocomplete,
  handleBackupInteraction,
} from '../commands/backup/index.js';
import type { CommandContext } from '../commands/types.js';

export function registerInteractionCreateEvent(
  client: Client,
  ctx: CommandContext,
): void {
  client.on('interactionCreate', (interaction) => {
    if (interaction.isAutocomplete()) {
      if (interaction.commandName === 'backup') {
        void handleBackupAutocomplete(interaction, ctx);
      }
      return;
    }

    if (!interaction.isChatInputCommand()) {
      return;
    }

    if (interaction.commandName === 'backup') {
      void handleBackupInteraction(interaction, ctx);
    }
  });
}
