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

export interface ActionPanel {
  action(action: 'start' | 'stop' | 'restart'): Promise<void>;
}

export interface PanelConfig {
  panelUrl: string;
  username: string;
  password: string;
  serverId: string;
  forwardedHttps: boolean;
}
