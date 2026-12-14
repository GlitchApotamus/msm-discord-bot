import { Events, type Client } from 'discord.js';
import { handleInteraction } from '../commands/minecraft.js';
import { Logger } from '../helpers/logger.js';
import type { ActionPanel, BotConfig } from '../types/index.js';


export function registerInteractionHandler(client: Client, panel: ActionPanel, config: BotConfig): void {
  client.on(Events.InteractionCreate, (interaction) => {
    handleInteraction(interaction, panel, config).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      Logger.from(client).error('interaction-create', 'Interaction error:', message);
    });
  });
}

export default {
  name: 'interactionCreate',
  async execute(interaction: Parameters<typeof handleInteraction>[0], panel: ActionPanel, config: BotConfig): Promise<void> {
    await handleInteraction(interaction, panel, config);
  },
};
