import type { PanelConfig, ServerOption, ServerStatusDetails } from '../types/index.js';

export class PanelClient {
  config: PanelConfig;
  fetch: typeof fetch;
  cookie: string | null;
  loginPromise: Promise<void> | null;
  loginRetryAfter: number;

  constructor(config: PanelConfig, fetchImpl: typeof fetch = fetch) {
    this.config = config;
    this.fetch = fetchImpl;
    this.cookie = null;
    this.loginPromise = null;
    this.loginRetryAfter = 0;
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
      const cookie = response.headers.getSetCookie().find((value) => value.startsWith('msm.sid='))?.split(';')[0];
      if (response.status !== 302 || location !== '/' || !cookie) {
        throw new Error(`Panel login failed (HTTP ${response.status}); check credentials and panel configuration`);
      }
      this.cookie = cookie;
    } catch (error) {
      this.loginRetryAfter = Date.now() + 15 * 60 * 1000;
      throw error;
    }
  }

  async request<T = Record<string, unknown>>(path: string, method = 'GET', retry = true): Promise<T> {
    await this.login();
    const cookie = this.cookie;
    const response = await this.fetch(`${this.config.panelUrl}${path}`, {
      method,
      headers: this.headers({ Cookie: cookie ?? '', Accept: 'application/json' }),
      redirect: 'manual',
      signal: AbortSignal.timeout(method === 'GET' ? 15000 : 120000),
    });
    if (response.status === 401 && retry) {
      if (this.cookie === cookie) this.cookie = null;
      return this.request<T>(path, method, false);
    }
    if (!response.ok) throw new Error(`Panel request failed (HTTP ${response.status})`);
    let data: T;
    try {
      data = await response.json() as T;
    } catch {
      throw new Error('Panel returned invalid JSON');
    }
    if ((data as { ok?: boolean })?.ok !== true) throw new Error('Panel returned an unsuccessful response');
    return data;
  }

  async requestAny<T = Record<string, unknown>>(path: string, method = 'GET', retry = true): Promise<T | null> {
    await this.login();
    const cookie = this.cookie;
    const response = await this.fetch(`${this.config.panelUrl}${path}`, {
      method,
      headers: this.headers({ Cookie: cookie ?? '', Accept: 'application/json' }),
      redirect: 'manual',
      signal: AbortSignal.timeout(method === 'GET' ? 15000 : 120000),
    });
    if (response.status === 401 && retry) {
      if (this.cookie === cookie) this.cookie = null;
      return this.requestAny<T>(path, method, false);
    }
    if (response.status === 204) return null;
    try {
      return await response.json() as T;
    } catch {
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

  async listServers(): Promise<ServerOption[]> {
    const payload = await this.requestAny<Record<string, unknown>>('/api/servers');
    const servers = payload && typeof payload === 'object' ? payload as Record<string, unknown> : {};

    if (!servers || typeof servers !== 'object') return [];

    const ifArray = Array.isArray((servers as { servers?: unknown }).servers) ? (servers as { servers?: unknown[] }).servers : undefined;
    if (ifArray) {
      return ifArray.flatMap((item) => {
        if (!item || typeof item !== 'object') return [];
        const candidate = item as Record<string, unknown>;
        const id = typeof candidate.server_id === 'string' ? candidate.server_id : typeof candidate.id === 'string' ? candidate.id : typeof candidate.serverId === 'string' ? candidate.serverId : null;
        const name = typeof candidate.server_name === 'string' ? candidate.server_name : typeof candidate.name === 'string' ? candidate.name : typeof candidate.serverName === 'string' ? candidate.serverName : null;
        if (!id || !name) return [];
        return [{ id, name }];
      });
    }

    const mapping = Object.entries(servers).flatMap(([key, value]) => {
      if (!value || typeof value !== 'object') return [];
      const server = value as Record<string, unknown>;
      const id = typeof server.server_id === 'string' ? server.server_id : typeof server.id === 'string' ? server.id : key;
      const name = typeof server.server_name === 'string' ? server.server_name : typeof server.name === 'string' ? server.name : typeof server.serverName === 'string' ? server.serverName : key;
      return [{ id, name }];
    });

    return mapping;
  }

  async resolveVersion(serverId = this.config.serverId): Promise<string | null> {
    if (!serverId) return null;
    const candidates = [
      `/api/servers/${encodeURIComponent(serverId)}`,
      '/api/servers',
      '/api/servers/live',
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
    const data = await this.request<{
      ok: boolean; servers?: Record<string, {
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
      }>
    }>('/api/servers/live');
    if (!serverId) throw new Error('No server ID was provided; choose a server from the available list');
    const server = data.servers?.[serverId];
    if (!server || typeof server.status !== 'string' || !server.status) {
      throw new Error('Configured server not found in panel status; check its ID and account permissions');
    }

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

  async action(action: 'start' | 'stop' | 'restart', serverId = this.config.serverId): Promise<void> {
    if (!serverId) throw new Error('No server selected; provide a server_id option or set MSM_SERVER_ID');
    if (!['start', 'stop', 'restart'].includes(action)) throw new Error('Invalid power action');
    await this.request(`/api/servers/${encodeURIComponent(serverId)}/${action}`, 'POST');
  }
}
