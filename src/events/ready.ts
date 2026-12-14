import { REST, Routes, type Client } from 'discord.js';
import { createCommand } from '../commands/minecraft.js';
import type { PanelClient } from '../structures/panel.js';
import type { BotConfig } from '../types/index.js';

export async function handleReady(client: Client, rest: REST, config: BotConfig, panel: PanelClient): Promise<void> {
  try {
    const servers = await panel.listServers().catch(() => []);
    const command = createCommand(servers);
    await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), { body: [command.toJSON()] });
    console.log(`Bot connected; commands ready${servers.length ? ` (${servers.length} server choice${servers.length === 1 ? '' : 's'} loaded)` : ''}.`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('Bot startup failed:', message);
    process.exitCode = 1;
    client.destroy();
  }
}
