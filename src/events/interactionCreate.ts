import { Events, type Client } from 'discord.js';
import { handleInteraction } from '../commands/minecraft.js';
import type { ActionPanel, BotConfig } from '../types/index.js';

export function registerInteractionHandler(client: Client, panel: ActionPanel, config: BotConfig): void {
  client.on(Events.InteractionCreate, (interaction) => {
    handleInteraction(interaction, panel, config).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error('Interaction error:', message);
    });
  });
}
