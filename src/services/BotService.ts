import { type REST, type Client } from 'discord.js';
import { loadEventHandlers } from '../handlers/events.js';
import { loadCommandHandlers } from '../handlers/commands.js';
import { Logger } from '../helpers/logger.js';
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

  private async register(): Promise<void> {
    const handlers = await loadEventHandlers();
    const commands = await loadCommandHandlers();
    const logger = Logger.from(this.client);

    logger.info('BOT', `Registered ${handlers.length} event handler(s): ${handlers.map((handler) => handler.name).join(', ')}`);
    logger.info('BOT', `Registered ${commands.length} command handler(s): ${commands.map((handler) => handler.name).join(', ')}`);

    for (const handler of handlers) {
      const invocation = async (...args: unknown[]) => {
        try {
          if (handler.name === 'clientReady') {
            await handler.execute(this.client, this.rest, this.config, this.panel);
            return;
          }
          if (handler.name === 'interactionCreate') {
            await handler.execute(args[0], this.panel, this.config);
            return;
          }
          await handler.execute(...args);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          logger.error('BOT', `${handler.name} handler failed:`, message);
        }
      };

      if (handler.once) {
        this.client.once(handler.name, (...args: unknown[]) => { void invocation(...args); });
      } else {
        this.client.on(handler.name, (...args: unknown[]) => { void invocation(...args); });
      }
    }
  }

  async start(): Promise<void> {
    const logger = Logger.from(this.client);
    logger.info('BOT', 'Starting bot...');
    await this.client.login(this.config.token);
    logger.info('BOT', `Bot started as ${this.client.user?.username ?? 'unknown user'}`);
  }
}
