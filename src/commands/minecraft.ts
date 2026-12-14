import { PermissionFlagsBits, SlashCommandBuilder, type AutocompleteInteraction, type ChatInputCommandInteraction, type Interaction, type SlashCommandStringOption, type SlashCommandSubcommandBuilder } from 'discord.js';
import type { ActionPanel, BotConfig, ServerOption } from '../types/index.js';

export function createCommand(_servers: ServerOption[] = []) {
  const withServerOption = (builder: SlashCommandSubcommandBuilder) => {
    builder.addStringOption((option: SlashCommandStringOption) => {
      option.setName('server').setDescription('Select a server').setRequired(true).setAutocomplete(true);
      return option;
    });
    return builder;
  };

  return new SlashCommandBuilder()
    .setName('minecraft')
    .setDescription('Manage the Minecraft server')
    .addSubcommand((s) => withServerOption(s.setName('start').setDescription('Start the server')))
    .addSubcommand((s) => withServerOption(s.setName('stop').setDescription('Stop the server')))
    .addSubcommand((s) => withServerOption(s.setName('restart').setDescription('Restart the server')));
}

async function buildServerChoices(panel: ActionPanel, config: BotConfig, interaction: AutocompleteInteraction): Promise<Array<{ name: string; value: string }>> {
  const servers = await panel.listServers?.() ?? [];
  const focused = interaction.options.getFocused().trim().toLowerCase();
  const matches = servers.filter((server) => {
    const haystacks = [server.name, server.id];
    return !focused || haystacks.some((value) => value.toLowerCase().includes(focused));
  });
  const choices = matches.slice(0, 25).map((server) => ({ name: server.name, value: server.id }));
  if (!choices.length && config.serverId) {
    return [{ name: config.serverName ?? config.serverId, value: config.serverId }];
  }
  return choices;
}

export const command = createCommand();

async function safeReply(interaction: ChatInputCommandInteraction, content: string): Promise<void> {
  const payload = { content, flags: 64 };
  if (interaction.deferred || interaction.replied) {
    await interaction.editReply(payload);
    return;
  }
  await interaction.reply(payload);
}

export async function handleInteraction(interaction: Interaction, panel: ActionPanel, config: BotConfig): Promise<void> {
  if (typeof interaction.isAutocomplete === 'function' && interaction.isAutocomplete() && interaction.commandName === 'minecraft') {
    const choices = await buildServerChoices(panel, config, interaction);
    await interaction.respond(choices);
    return;
  }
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
    const serverOption = 'getString' in interaction.options && typeof interaction.options.getString === 'function'
      ? interaction.options.getString('server')
      : undefined;
    const serverId = serverOption ?? config.serverId ?? undefined;
    const powerAction = action as 'start' | 'stop' | 'restart';
    await panel.action(powerAction, serverId);
    const targetName = serverId ? serverId : (config.serverName ?? 'the selected server');
    await interaction.editReply({ content: `${powerAction} request completed for ${targetName}.`, allowedMentions: { parse: [] } });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('Discord command failed:', message);
    await interaction.editReply('The panel request failed. Check the bot logs for details.');
  }
}

