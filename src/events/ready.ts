import { REST, Routes, type Client } from 'discord.js';
import { command } from '../commands/minecraft.js';
import type { BotConfig } from '../types/index.js';

export async function handleReady(client: Client, rest: REST, config: BotConfig): Promise<void> {
  try {
    await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), { body: [command.toJSON()] });
    console.log('Bot connected; commands ready.');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('Bot startup failed:', message);
    process.exitCode = 1;
    client.destroy();
  }
}
