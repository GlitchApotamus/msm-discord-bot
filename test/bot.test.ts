import test from 'node:test';
import assert from 'node:assert/strict';
import { PermissionFlagsBits } from 'discord.js';
import { handleInteraction } from '../src/structures/bot.js';

test('power commands require Manage Server and never call the panel when denied', async () => {
  let called = false;
  let reply: { content: string; flags: number } | undefined;
  const interaction = {
    isChatInputCommand: () => true,
    commandName: 'minecraft',
    guildId: 'guild',
    options: { getSubcommand: () => 'stop' },
    memberPermissions: { has: (permission: bigint) => { assert.equal(permission, PermissionFlagsBits.ManageGuild); return false; } },
    reply: async (value: { content: string; flags: number }) => { reply = value; },
  } as any;
  await handleInteraction(interaction, { action: async () => { called = true; } }, {
    token: 't',
    clientId: '123456789012345',
    guildId: 'guild',
    serverName: 'SMP',
  });
  assert.equal(called, false);
  assert.match(reply!.content, /Manage Server/);
  assert.equal(reply!.flags, 64);
});

test('authorized power commands defer and report success', async () => {
  const calls: Array<string | [string]> = [];
  const interaction = {
    isChatInputCommand: () => true,
    commandName: 'minecraft',
    guildId: 'guild',
    options: { getSubcommand: () => 'start', getString: () => undefined },
    memberPermissions: { has: () => true },
    deferReply: async () => calls.push('deferred'),
    editReply: async (reply: { content: string }) => calls.push(reply.content),
  } as any;
  await handleInteraction(interaction, { action: async (action: 'start' | 'stop' | 'restart') => { calls.push(action); return undefined; } }, {
    token: 't',
    clientId: '123456789012345',
    guildId: 'guild',
    serverName: 'SMP',
  });
  assert.deepEqual(calls, ['deferred', 'start', 'start request completed for SMP.']);
});

test('autocomplete resolves matching server choices', async () => {
  const responds: Array<Array<{ name: string; value: string }>> = [];
  const interaction = {
    isAutocomplete: () => true,
    commandName: 'minecraft',
    options: { getFocused: () => 'beta' },
    respond: async (choices: Array<{ name: string; value: string }>) => { responds.push(choices); },
  } as any;

  await handleInteraction(interaction, {
    listServers: async () => [
      { id: 'srv_alpha', name: 'Alpha' },
      { id: 'srv_beta', name: 'Beta' },
      { id: 'srv_gamma', name: 'Gamma' },
    ],
    action: async () => undefined,
  }, {
    token: 't',
    clientId: '123456789012345',
    guildId: 'guild',
    serverId: 'srv_beta',
    serverName: 'Beta',
  });

  assert.deepEqual(responds[0], [
    { name: 'Beta', value: 'srv_beta' },
  ]);
});
