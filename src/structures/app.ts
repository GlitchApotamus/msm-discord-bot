import { Client, GatewayIntentBits, Partials, REST } from 'discord.js';
import { loadConfig } from '../config.js';
import { Logger } from '../helpers/logger.js';
import { PanelClient } from './panel.js';
import { BotService } from '../services/BotService.js';

export function createBotApp() {
  const config = loadConfig();
  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds
    ],
    partials: [
      Partials.Channel,
      Partials.Message,
      Partials.GuildMember,
      Partials.User,
      Partials.Reaction,
    ],
  });
  client.logger = new Logger();
  const panel = new PanelClient(config, fetch, client);
  const rest = new REST({ version: '10' }).setToken(config.token);
  const bot = new BotService(client, rest, config, panel);

  process.on('SIGTERM', () => { client.destroy(); });
  process.on('SIGINT', () => { client.destroy(); });

  return { bot, client, config };
}

export const { bot, client } = createBotApp();

export async function startBot(): Promise<void> {
  await bot.start();
}
