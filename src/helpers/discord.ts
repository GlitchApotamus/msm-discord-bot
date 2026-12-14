import type { ChatInputCommandInteraction } from 'discord.js';

export async function safeReply(interaction: ChatInputCommandInteraction, content: string): Promise<void> {
    const payload = { content, flags: 64 };
    if (interaction.deferred || interaction.replied) {
        await interaction.editReply(payload);
        return;
    }
    await interaction.reply(payload);
}
