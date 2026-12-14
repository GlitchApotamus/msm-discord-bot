import type { AppConfig } from './types/index.js';

type Env = NodeJS.ProcessEnv;

function required(env: Env, name: string): string {
  const value = env[name]?.trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
}

export function loadConfig(env: Env = process.env): AppConfig {
  const url = new URL(required(env, 'MSM_URL'));
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) {
    throw new Error('MSM_URL must be an HTTP(S) origin without credentials or a path');
  }
  const id = env.MSM_SERVER_ID?.trim();
  if (id && !/^srv_[A-Za-z0-9_-]{1,40}$/.test(id)) throw new Error('MSM_SERVER_ID is invalid');
  const forwardedHttps = env.MSM_FORWARDED_HTTPS || 'false';
  if (!['true', 'false'].includes(forwardedHttps)) throw new Error('MSM_FORWARDED_HTTPS must be true or false');
  if (!env.MSM_PASSWORD) throw new Error('MSM_PASSWORD is required');
  const discordIds = ['DISCORD_CLIENT_ID', 'DISCORD_GUILD_ID'] as const;
  const ids = Object.fromEntries(discordIds.map((name) => {
    const value = required(env, name);
    if (!/^\d{15,20}$/.test(value)) throw new Error(`${name} must be a Discord ID`);
    return [name, value] as const;
  })) as Record<typeof discordIds[number], string>;
  return {
    token: required(env, 'DISCORD_TOKEN'),
    clientId: ids.DISCORD_CLIENT_ID,
    guildId: ids.DISCORD_GUILD_ID,
    panelUrl: url.origin,
    username: required(env, 'MSM_USERNAME'),
    password: env.MSM_PASSWORD,
    serverId: id || undefined,
    serverName: env.MSM_SERVER_NAME?.trim().slice(0, 100) || 'Minecraft server',
    forwardedHttps: forwardedHttps === 'true',
  };
}
