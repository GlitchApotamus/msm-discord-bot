import type { Client } from "discord.js";
import type { Logger } from "../helpers/logger.js";

export interface AppConfig {
  token: string;
  clientId: string;
  guildId: string;
  panelUrl: string;
  username: string;
  password: string;
  serverId?: string;
  serverName?: string;
  forwardedHttps: boolean;
}

export interface BotConfig {
  token: string;
  clientId: string;
  guildId: string;
  serverId?: string;
  serverName?: string;
}

export interface ServerStatusDetails {
  status: string;
  players?: number;
  maxPlayers?: number;
  uptimeSeconds?: number;
  message?: string;
}

export interface ServerOption {
  id: string;
  name: string;
}

export interface StatusPanel {
  status(serverId?: string): Promise<string>;
  statusDetails?(serverId?: string): Promise<ServerStatusDetails>;
}

export interface ActionPanel {
  status?(serverId?: string): Promise<string>;
  statusDetails?(serverId?: string): Promise<ServerStatusDetails>;
  listServers?(): Promise<ServerOption[]>;
  action(action: 'start' | 'stop' | 'restart', serverId?: string): Promise<void>;
}

export interface PanelConfig {
  panelUrl: string;
  username: string;
  password: string;
  serverId?: string;
  forwardedHttps: boolean;
}

export type AppClient = Client & { logger: Logger }

declare module 'discord.js' {
  interface Client {
    logger: Logger;
  }
}