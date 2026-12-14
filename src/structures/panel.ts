import type { PanelConfig, ServerOption, ServerStatusDetails } from '../types/index.js';
import type { Client } from 'discord.js';
import { Logger } from '../helpers/logger.js';

interface PanelStatusPayload {
  ok: boolean;
  servers?: Record<string, {
    status?: string;
    startedAt?: string | null;
    started_at?: string | null;
    uptimeSeconds?: number | string | null;
    uptime?: number | string | null;
    phase?: string | null;
    players?: { online?: number; max?: number } | number | null;
    version?: string;
    mc_version?: string;
    mcVersion?: string;
    message?: string | null;
  }>;
}

export class PanelClient {
  config: PanelConfig;
  fetch: typeof fetch;
  cookie: string | null;
  loginPromise: Promise<void> | null;
  loginRetryAfter: number;
  client: Client;

  constructor(config: PanelConfig, fetchImpl: typeof fetch = fetch, client: Client = {} as Client) {
    this.config = config;
    this.fetch = fetchImpl;
    this.cookie = null;
    this.loginPromise = null;
    this.loginRetryAfter = 0;
    this.client = client;
  }

  headers(extra: Record<string, string> = {}): Record<string, string> {
    return {
      ...(this.config.forwardedHttps ? { 'X-Forwarded-Proto': 'https' } : {}),
      Origin: this.config.panelUrl,
      ...extra,
    };
  }

  async login(): Promise<void> {
    if (this.cookie) return;
    if (this.loginPromise) return this.loginPromise;
    if (Date.now() < this.loginRetryAfter) throw new Error('Panel login is temporarily paused after a failure');
    this.loginPromise = this.performLogin();
    try {
      await this.loginPromise;
    } finally {
      this.loginPromise = null;
    }
  }

  async performLogin(): Promise<void> {
    try {
      const response = await this.fetch(`${this.config.panelUrl}/login`, {
        method: 'POST',
        headers: this.headers({ 'Content-Type': 'application/x-www-form-urlencoded' }),
        body: new URLSearchParams({ username: this.config.username, password: this.config.password }),
        redirect: 'manual',
        signal: AbortSignal.timeout(15000),
      });
      const location = response.headers.get('location');
      if (location?.startsWith('/login/2fa')) throw new Error('Panel account requires 2FA; use a dedicated account without 2FA');
      const setCookieValues = response.headers.getSetCookie?.() ?? response.headers.get('set-cookie') ? [response.headers.get('set-cookie')!] : [];
      const cookie = setCookieValues
        .flatMap((value) => typeof value === 'string' ? value.split(',') : [value])
        .find((value) => value.trim().startsWith('msm.sid='))
        ?.split(';')[0]
        ?.trim();
      const isRedirectSuccess = response.status === 302 && (location === '/' || location === '' || location === null);
      if (!isRedirectSuccess || !cookie) {
        throw new Error(`Panel login failed (HTTP ${response.status}); check credentials and panel configuration`);
      }
      this.cookie = cookie;
    } catch (error) {
      this.loginRetryAfter = Date.now() + 15 * 60 * 1000;
      throw error;
    }
  }

  private authHeaders(cookie?: string | null): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...this.headers(),
    };
    if (cookie) {
      headers.Cookie = cookie;
    }
    return headers;
  }

  async request<T = Record<string, unknown>>(path: string, method = 'GET', retry = true): Promise<T> {
    await this.login();
    const cookie = this.cookie;
    const response = await this.fetch(`${this.config.panelUrl}${path}`, {
      method,
      headers: this.authHeaders(cookie),
      redirect: 'manual',
      signal: AbortSignal.timeout(method === 'GET' ? 15000 : 120000),
    });
    if (response.status === 401 && retry) {
      if (this.cookie === cookie) this.cookie = null;
      return this.request<T>(path, method, false);
    }
    if (!response.ok) throw new Error(`Panel request failed (HTTP ${response.status})`);
    const responseText = await response.text();
    let data: T;
    try {
      data = JSON.parse(responseText) as T;
    } catch {
      throw new Error(`Panel returned invalid JSON for ${path}: ${responseText.slice(0, 1000)}`);
    }
    if ((data as { ok?: boolean })?.ok !== true && !Array.isArray(data) && typeof data !== 'object') {
      throw new Error(`Panel returned an unsuccessful response for ${path}: ${responseText.slice(0, 1000)}`);
    }
    return data;
  }

  async requestAny<T = Record<string, unknown>>(path: string, method = 'GET', retry = true): Promise<T | null> {
    await this.login();
    const cookie = this.cookie;
    const response = await this.fetch(`${this.config.panelUrl}${path}`, {
      method,
      headers: this.authHeaders(cookie),
      redirect: 'manual',
      signal: AbortSignal.timeout(method === 'GET' ? 15000 : 120000),
    });
    if (response.status === 401 && retry) {
      if (this.cookie === cookie) this.cookie = null;
      return this.requestAny<T>(path, method, false);
    }
    if (response.status === 204) return null;
    const responseText = await response.text();
    try {
      return JSON.parse(responseText) as T;
    } catch {
      Logger.from(this.client).warn('panel', `Panel returned non-JSON for ${path}: ${responseText.slice(0, 1000)}`);
      return null;
    }
  }

  isMinecraftVersion(value: string): boolean {
    const trimmed = value.trim();
    if (!trimmed) return false;
    if (/^(LATEST|SNAPSHOT)$/i.test(trimmed)) return true;
    const normalized = trimmed.replace(/^v/i, '');
    if (/^\d+(?:\.\d+)+$/.test(normalized) && !/^\d+\.\d+\.\d+$/.test(normalized)) {
      return false;
    }
    const match = normalized.match(/^(?:1\.\d{1,2}(?:\.\d{1,2})?(?:[-._][A-Za-z0-9]+)*|[0-9]{2}w[0-9]{2}[A-Za-z])$/i);
    return Boolean(match);
  }

  formatVersionLabel(type: string | null | undefined, version: string | null): string | null {
    if (!version) return null;
    const fallback = version.trim();
    const normalizedType = type?.trim().toUpperCase();
    const name = normalizedType && {
      FABRIC: 'Fabric',
      FORGE: 'Forge',
      NEOFORGE: 'NeoForge',
      QUILT: 'Quilt',
      PAPER: 'Paper',
      PURPUR: 'Purpur',
      SPIGOT: 'Spigot',
      BUKKIT: 'Bukkit',
      FOLIA: 'Folia',
      LEAF: 'Leaf',
      PUFFERFISH: 'Pufferfish',
      VANILLA: 'Vanilla',
    }[normalizedType];
    return name ? `${name} ${fallback}` : fallback;
  }

  extractType(value: unknown): string | null {
    if (!value || typeof value !== 'object') return null;
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      const keyLower = key.toLowerCase();
      if (['type', 'server_type', 'servertype', 'kind', 'serverkind', 'flavor', 'server_flavor', 'serverflavor'].includes(keyLower)) {
        if (typeof nested === 'string' && nested.trim()) return nested.trim();
      }
      const found = this.extractType(nested);
      if (found) return found;
    }
    return null;
  }

  extractVersion(value: unknown): string | null {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed) return null;
      if (/^(LATEST|SNAPSHOT)$/i.test(trimmed)) return trimmed;
      const normalized = trimmed.replace(/^v/i, '');
      const match = normalized.match(/^(?:1\.\d{1,2}(?:\.\d{1,2})?(?:[-._][A-Za-z0-9]+)*|[0-9]{2}w[0-9]{2}[A-Za-z])$/i);
      return match ? match[0] : null;
    }
    if (Array.isArray(value)) {
      for (const item of value) {
        const found = this.extractVersion(item);
        if (found) return found;
      }
      return null;
    }
    if (!value || typeof value !== 'object') return null;
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      const keyLower = key.toLowerCase();
      const shouldInspect = [
        'mc_version', 'mcversion', 'minecraft_version', 'minecraftversion', 'server_version', 'serverversion', 'version',
        'mc-version', 'game_version', 'gameversion', 'version_info', 'versioninfo', 'env', 'environment', 'metadata', 'meta', 'details'
      ].includes(keyLower)
        || (keyLower.includes('minecraft') && keyLower.includes('version'))
        || (keyLower.includes('mc') && keyLower.endsWith('version'))
        || keyLower.includes('version');
      if (shouldInspect) {
        const result = this.extractVersion(nested);
        if (result) return result;
      }
      if (keyLower === 'status' || keyLower === 'phase' || keyLower === 'loader_version' || keyLower === 'fabric_loader_version') continue;
      const found = this.extractVersion(nested);
      if (found) return found;
    }
    return null;
  }

  private static extractServerId(candidate: Record<string, unknown>, fallbackId?: string): string | null {
    const idCandidates = [
      candidate.server_id,
      candidate.serverId,
      candidate.id,
      candidate.server,
      candidate.server_id_string,
      candidate.serverIdString,
      candidate.uuid,
    ];
    for (const value of idCandidates) {
      if (typeof value === 'string' && value.trim()) return value.trim();
      if (value && typeof value === 'object') {
        const nested = value as Record<string, unknown>;
        const nestedId = this.extractServerId(nested, fallbackId);
        if (nestedId) return nestedId;
      }
    }
    return typeof fallbackId === 'string' && fallbackId.trim() ? fallbackId.trim() : null;
  }

  private static extractServerName(candidate: Record<string, unknown>, fallbackName?: string): string | null {
    const nameCandidates = [
      candidate.server_name,
      candidate.serverName,
      candidate.display_name,
      candidate.displayName,
      candidate.name,
      candidate.title,
      candidate.label,
      candidate.serverLabel,
      candidate.server_label,
      candidate.hostname,
    ];
    for (const value of nameCandidates) {
      if (typeof value === 'string' && value.trim()) return value.trim();
      if (value && typeof value === 'object') {
        const nested = value as Record<string, unknown>;
        const nestedName = this.extractServerName(nested, fallbackName);
        if (nestedName) return nestedName;
      }
    }
    return typeof fallbackName === 'string' && fallbackName.trim() ? fallbackName.trim() : null;
  }

  async listServers(): Promise<ServerOption[]> {
    const candidates = [
      '/api/servers/live',
      '/api/servers',
      '/servers',
      '/api/v1/servers/live',
      '/api/v1/servers',
      '/api/v1/servers/list',
    ];

    for (const path of candidates) {
      const payload = await this.requestAny<Record<string, unknown>>(path).catch(() => null);
      if (!payload || typeof payload !== 'object') continue;

      const serversValue = (payload as { servers?: unknown }).servers;
      const rawServers = Array.isArray(serversValue)
        ? serversValue
        : Array.isArray((payload as { items?: unknown }).items)
          ? (payload as { items?: unknown[] }).items
          : Array.isArray((payload as { data?: unknown }).data)
            ? (payload as { data?: unknown[] }).data
            : undefined;

      if (rawServers) {
        const parsed = rawServers.flatMap((item) => {
          if (!item || typeof item !== 'object') return [];
          const candidate = item as Record<string, unknown>;
          const id = PanelClient.extractServerId(candidate);
          const name = PanelClient.extractServerName(candidate, id ?? undefined);
          if (!id || !name) return [];
          return [{ id, name }];
        });
        if (parsed.length) return parsed;
      }

      const mapServers = serversValue && typeof serversValue === 'object' && !Array.isArray(serversValue)
        ? Object.entries(serversValue as Record<string, unknown>)
        : Object.entries(payload).flatMap(([key, value]) => {
          if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
          return [[key, value] as const];
        });

      const mapping = mapServers.flatMap(([key, value]) => {
        if (!value || typeof value !== 'object') {
          const id = typeof key === 'string' && key.trim() ? key.trim() : null;
          if (!id) return [];
          return [{ id, name: id }];
        }

        const candidate = value as Record<string, unknown>;
        const id = typeof key === 'string' && key.trim() ? key.trim() : PanelClient.extractServerId(candidate);
        const name = PanelClient.extractServerName(candidate, id ?? undefined) ?? id ?? key;
        if (!id || !name) return [];
        return [{ id, name }];
      });
      if (mapping.length) return mapping;
    }

    const fallback = this.config.serverId ? [{ id: this.config.serverId, name: this.config.serverId }] : [];
    return fallback;
  }

  async resolveVersion(serverId = this.config.serverId): Promise<string | null> {
    if (!serverId) return null;
    const candidates = [
      `/api/servers/${encodeURIComponent(serverId)}`,
      `/servers/${encodeURIComponent(serverId)}`,
      `/api/v1/servers/${encodeURIComponent(serverId)}`,
      '/api/servers/live',
      '/servers',
      '/api/v1/servers',
    ];

    for (const path of candidates) {
      const payload = await this.requestAny<Record<string, unknown>>(path);
      if (!payload) continue;
      const version = this.extractVersion(payload);
      if (version) return version;
    }

    return null;
  }

  async status(serverId = this.config.serverId): Promise<string> {
    const details = await this.statusDetails(serverId);
    return details.status;
  }

  async statusDetails(serverId = this.config.serverId): Promise<ServerStatusDetails> {
    const routes = ['/api/servers/live', '/servers/live', '/api/v1/servers/live'];
    let lastError: unknown = null;
    if (!serverId) throw new Error('No server ID was provided; choose a server from the available list');

    for (const route of routes) {
      try {
        const payload = await this.request<PanelStatusPayload>(route);
        const server = payload.servers?.[serverId];
        if (server && typeof server.status === 'string' && server.status) {
          const status = server.status.toLowerCase();
          const startedAtValue = typeof server.startedAt === 'string' ? server.startedAt : typeof server.started_at === 'string' ? server.started_at : null;
          const startedAt = startedAtValue ? Date.parse(startedAtValue) : Number.NaN;
          const playerInfo = typeof server.players === 'object' && server.players !== null ? server.players : { online: 0, max: 0 };
          const playersOnline = typeof playerInfo === 'object' && typeof playerInfo.online === 'number' ? playerInfo.online : typeof server.players === 'number' ? server.players : 0;
          const maxPlayers = typeof playerInfo === 'object' && typeof playerInfo.max === 'number' ? playerInfo.max : 0;
          const parsedUptime = typeof server.uptimeSeconds === 'number' ? server.uptimeSeconds : typeof server.uptime === 'number' ? server.uptime : typeof server.uptimeSeconds === 'string' ? Number(server.uptimeSeconds) : typeof server.uptime === 'string' ? Number(server.uptime) : Number.NaN;
          const motd = typeof server.message === 'string' && server.message.trim() ? server.message.trim() : typeof server.phase === 'string' && server.phase.trim() ? server.phase.trim() : (status === 'running' ? 'Welcome to this shit hold' : status);
          return {
            status: server.status,
            players: playersOnline,
            maxPlayers,
            uptimeSeconds: Number.isFinite(parsedUptime) ? Math.max(0, Math.floor(parsedUptime)) : Number.isFinite(startedAt) ? Math.max(0, Math.floor((Date.now() - startedAt) / 1000)) : 0,
            message: motd,
          };
        }
        lastError = new Error('Configured server not found in panel status; check its ID and account permissions');
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const statusCode = /HTTP (\d+)/.exec(message)?.[1];
        if (statusCode && ['404', '405'].includes(statusCode)) {
          lastError = error;
          continue;
        }
        throw error;
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Panel status request failed');
  }

  async action(action: 'start' | 'stop' | 'restart', serverId = this.config.serverId): Promise<void> {
    if (!serverId) throw new Error('No server selected; provide a server_id option or set MSM_SERVER_ID');
    if (!['start', 'stop', 'restart'].includes(action)) throw new Error('Invalid power action');
    const routes = [
      `/api/servers/${encodeURIComponent(serverId)}/${action}`,
      `/servers/${encodeURIComponent(serverId)}/${action}`,
      `/api/v1/servers/${encodeURIComponent(serverId)}/${action}`,
    ];
    let lastError: unknown = null;
    for (const route of routes) {
      try {
        const payload = await this.request<Record<string, unknown>>(route, 'POST');
        if (payload && typeof payload === 'object' && 'ok' in payload && payload.ok === false) {
          const message = typeof payload.error === 'string' && payload.error.trim() ? payload.error.trim() : `Panel ${action} request rejected for ${serverId}`;
          throw new Error(message);
        }
        return;
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError instanceof Error ? lastError : new Error(`Panel ${action} request failed`);
  }
}
