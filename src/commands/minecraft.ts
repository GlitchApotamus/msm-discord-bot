import { PermissionFlagsBits, SlashCommandBuilder, type ChatInputCommandInteraction, type Interaction } from 'discord.js';
import type { ActionPanel, BotConfig } from '../types/index.js';

export const command = new SlashCommandBuilder()
  .setName('minecraft')
  .setDescription('Manage the Minecraft server')
  .addSubcommand((s) => s.setName('start').setDescription('Start the server'))
  .addSubcommand((s) => s.setName('stop').setDescription('Stop the server'))
  .addSubcommand((s) => s.setName('restart').setDescription('Restart the server'));

async function safeReply(interaction: ChatInputCommandInteraction, content: string): Promise<void> {
  const payload = { content, flags: 64 };
  if (interaction.deferred || interaction.replied) {
    await interaction.editReply(payload);
    return;
  }
  await interaction.reply(payload);
}

export async function handleInteraction(interaction: Interaction, panel: ActionPanel, config: BotConfig): Promise<void> {
  if (!interaction.isChatInputCommand() || interaction.commandName !== 'minecraft') return;
  if (interaction.guildId !== config.guildId) {
    await safeReply(interaction, 'This command is not available here.');
    return;
  }
  const action = interaction.options.getSubcommand();
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
    await safeReply(interaction, 'Manage Server permission is required for power actions.');
    return;
  }
  await interaction.deferReply({ flags: 64 });
  try {
    const powerAction = action as 'start' | 'stop' | 'restart';
    await panel.action(powerAction);
    await interaction.editReply({ content: `${powerAction} request completed for ${config.serverName}.`, allowedMentions: { parse: [] } });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('Discord command failed:', message);
    await interaction.editReply('The panel request failed. Check the bot logs for details.');
  }
}

