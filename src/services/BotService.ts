import { Events, type Client, type REST } from 'discord.js';
import { registerInteractionHandler } from '../events/interactionCreate.js';
import { handleReady } from '../events/ready.js';
import type { BotConfig } from '../types/index.js';
import type { PanelClient } from '../structures/panel.js';

export class BotService {
  constructor(
    readonly client: Client,
    private readonly rest: REST,
    private readonly config: BotConfig,
    private readonly panel: PanelClient,
  ) {
    this.register();
  }

  private register(): void {
    this.client.on(Events.Error, (error) => console.error('Discord client error:', error.message));
    registerInteractionHandler(this.client, this.panel, this.config);
    this.client.once(Events.ClientReady, () => {
      void handleReady(this.client, this.rest, this.config, this.panel);
    });
  }

  async start(): Promise<void> {
    await this.client.login(this.config.token);
  }
}
