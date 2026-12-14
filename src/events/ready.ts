import { REST, Routes, type Client } from 'discord.js';
import { createCommand } from '../commands/minecraft.js';
import { Logger } from '../helpers/logger.js';
import type { PanelClient } from '../structures/panel.js';
import type { BotConfig } from '../types/index.js';


export async function handleReady(client: Client, rest: REST, config: BotConfig, panel: PanelClient): Promise<void> {
  const logger = Logger.from(client);
  try {
    logger.info('ready', 'Connecting to MSM panel API...');
    const discoveryRoute = '/api/servers/live';
    logger.info('ready', `MSM panel discovery route: ${discoveryRoute}`);

    const servers = await panel.listServers().catch((error) => {
      logger.warn('ready', `MSM panel ${discoveryRoute} request failed while loading server choices:`, error instanceof Error ? error.message : String(error));
      return [];
    });
    if (servers.length === 0) {
      const fallback = config.serverId ? ` (fallback server configured: ${config.serverId})` : '';
      logger.warn('ready', `MSM panel API is reachable, but no server entries were returned from ${discoveryRoute}${fallback}. The bot can still act on an explicitly selected server or configured fallback.`);
    } else {
      logger.info('ready', `MSM panel connected; ${servers.length} server choice${servers.length === 1 ? '' : 's'} available.`);
    }
    if (typeof (panel as PanelClient & { config?: { panelUrl?: string } }).config?.panelUrl === 'string') {
      logger.info('ready', `MSM panel URL: ${(panel as PanelClient & { config?: { panelUrl?: string } }).config?.panelUrl ?? 'unknown'}`);
    }
    const command = createCommand(servers);
    await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), { body: [command.toJSON()] });
    logger.info('ready', `Discord slash command registered for guild ${config.guildId}.`);
    logger.info('ready', `Bot connected; commands ready${servers.length ? ` (${servers.length} server choice${servers.length === 1 ? '' : 's'} loaded)` : ' (no autocomplete server list available).'}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('Bot startup failed:', message);
    process.exitCode = 1;
    client.destroy();
  }
}

export default {
  name: 'clientReady',
  once: true,
  async execute(client: Client, rest: REST, config: BotConfig, panel: PanelClient): Promise<void> {
    await handleReady(client, rest, config, panel);
  },
};
