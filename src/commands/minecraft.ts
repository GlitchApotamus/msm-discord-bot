import { EmbedBuilder, PermissionFlagsBits, SlashCommandBuilder, type AutocompleteInteraction, type Interaction, type SlashCommandStringOption, type SlashCommandSubcommandBuilder } from 'discord.js';
import { safeReply } from '../helpers/discord.js';
import { Logger } from '../helpers/logger.js';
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

function actionColor(action: 'start' | 'stop' | 'restart'): number {
  switch (action) {
    case 'start': return 0x3fb950;
    case 'stop': return 0xf85149;
    case 'restart': return 0xfbbf24;
    default: return 0x5865f2;
  }
}

function actionEmoji(action: 'start' | 'stop' | 'restart'): string {
  switch (action) {
    case 'start': return '▶️';
    case 'stop': return '⏹️';
    case 'restart': return '🔄';
    default: return '⚙️';
  }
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
    const serverLabel = serverId ? serverId : config.serverName ?? 'the selected server';
    const embed = new EmbedBuilder()
      .setColor(actionColor(powerAction))
      .setTitle(`${actionEmoji(powerAction)} ${powerAction.charAt(0).toUpperCase() + powerAction.slice(1)} request sent`)
      .setDescription(`The ${powerAction} action has been queued.`)
      .addFields(
        { name: 'Server', value: serverLabel, inline: true },
        { name: 'Status', value: powerAction === 'start' ? 'Starting' : powerAction === 'stop' ? 'Stopping' : 'Restarting', inline: true },
      )
      .setTimestamp(new Date())
      .setFooter({ text: 'Minecraft Server Manager' });
    await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    Logger.from(interaction.client).error('minecraft-command', 'Discord command failed:', message);
    const embed = new EmbedBuilder()
      .setColor(0xf85149)
      .setTitle('⚠️ Action failed')
      .setDescription('The panel request failed. Check the bot logs for details.')
      .addFields({ name: 'Error', value: message.slice(0, 1000) || 'Unknown panel error' })
      .setTimestamp(new Date())
      .setFooter({ text: 'Minecraft Server Manager' });
    await interaction.editReply({ embeds: [embed] });
  }
}

export default {
  name: 'minecraft',
  data: command,
  async execute(interaction: Interaction, panel: ActionPanel, config: BotConfig): Promise<void> {
    await handleInteraction(interaction, panel, config);
  },
};

