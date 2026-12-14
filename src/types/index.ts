export interface AppConfig {
  token: string;
  clientId: string;
  guildId: string;
  panelUrl: string;
  username: string;
  password: string;
  serverId: string;
  serverName: string;
  forwardedHttps: boolean;
}

export interface BotConfig {
  token: string;
  clientId: string;
  guildId: string;
  serverName: string;
}

export interface ServerStatusDetails {
  status: string;
  players?: number;
  maxPlayers?: number;
  uptimeSeconds?: number;
  message?: string;
}

export interface StatusPanel {
  status(): Promise<string>;
  statusDetails?(): Promise<ServerStatusDetails>;
}

export interface ActionPanel {
  status?(): Promise<string>;
  statusDetails?(): Promise<ServerStatusDetails>;
  action(action: 'start' | 'stop' | 'restart'): Promise<void>;
}

export interface PanelConfig {
  panelUrl: string;
  username: string;
  password: string;
  serverId: string;
  forwardedHttps: boolean;
}
