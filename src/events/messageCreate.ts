import type { Client } from 'discord.js';
import { handlePrefixMessage } from '../commands/prefix.js';
import type { CommandContext } from '../commands/types.js';

export function registerMessageCreateEvent(
  client: Client,
  ctx: CommandContext,
): void {
  client.on('messageCreate', (message) => {
    void handlePrefixMessage(message, ctx);
  });
}
