import test from 'node:test';
import assert from 'node:assert/strict';
import { PermissionFlagsBits } from 'discord.js';
import { handleInteraction } from '../src/structures/bot.js';
import { runCommand } from '../src/handlers/commands.js';
import { runEvent } from '../src/handlers/events.js';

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
  const calls: Array<string> = [];
  const interaction = {
    isChatInputCommand: () => true,
    commandName: 'minecraft',
    guildId: 'guild',
    options: { getSubcommand: () => 'start', getString: () => undefined },
    memberPermissions: { has: () => true },
    deferReply: async () => calls.push('deferred'),
    editReply: async (reply: { embeds?: Array<{ data?: { title?: string } }> }) => {
      calls.push(reply.embeds?.[0]?.data?.title ?? 'missing-embed-title');
    },
  } as any;
  await handleInteraction(interaction, { action: async (action: 'start' | 'stop' | 'restart') => { calls.push(action); return undefined; } }, {
    token: 't',
    clientId: '123456789012345',
    guildId: 'guild',
    serverName: 'SMP',
  });
  assert.deepEqual(calls, ['deferred', 'start', '▶️ Start request sent']);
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

test('command registry runs the minecraft command by name', async () => {
  const calls: string[] = [];
  await runCommand('minecraft', {
    isChatInputCommand: () => true,
    commandName: 'minecraft',
    guildId: 'guild',
    options: { getSubcommand: () => 'start', getString: () => undefined },
    memberPermissions: { has: () => true },
    deferReply: async () => calls.push('defer'),
    editReply: async (reply: { embeds?: Array<{ data?: { title?: string } }> }) => {
      calls.push(reply.embeds?.[0]?.data?.title ?? 'missing-embed-title');
    },
  }, {
    action: async (action: 'start' | 'stop' | 'restart') => { calls.push(action); },
  }, {
    token: 't',
    clientId: '123456789012345',
    guildId: 'guild',
    serverName: 'SMP',
  });

  assert.deepEqual(calls, ['defer', 'start', '▶️ Start request sent']);
});

test('event registry runs the ready handler by name', async () => {
  const events: string[] = [];
  const result = await runEvent('clientReady', {
    destroy: () => undefined,
  }, {
    put: async () => events.push('registered'),
  }, {
    clientId: '123456789012345',
    guildId: 'guild',
  }, {
    listServers: async () => [{ id: 'srv_123', name: 'SMP' }],
  });

  assert.equal(result, undefined);
  assert.deepEqual(events, ['registered']);
});

test('event registry names match discord event names', async () => {
  const handlers = await import('../src/handlers/events.js').then((mod) => mod.loadEventHandlers());
  const names = (await handlers).map((handler) => handler.name).sort();
  assert.ok(names.includes('clientReady'));
  assert.ok(names.includes('interactionCreate'));
});
