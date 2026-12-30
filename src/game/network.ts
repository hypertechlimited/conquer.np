import type { ArchetypeId, CommandPayload, FlagDesign, MatchSnapshot, RoomState } from './types';

export const MP_SERVER_STORAGE_KEY = 'ballot_peaks_mp_server_url';

export interface MpServerResolution {
  url: string | null;
  source: 'custom' | 'env' | 'same_host' | 'none';
  isStaticHost: boolean;
}

export function isStaticHosting(): boolean {
  if (import.meta.env.VITE_STATIC_BUILD === 'true') return true;
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return host.endsWith('.github.io') || host === 'github.io';
}

export function loadSavedMpServerUrl(): string {
  try {
    return localStorage.getItem(MP_SERVER_STORAGE_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function saveMpServerUrl(url: string): void {
  try {
    const trimmed = url.trim();
    if (!trimmed) {
      localStorage.removeItem(MP_SERVER_STORAGE_KEY);
    } else {
      localStorage.setItem(MP_SERVER_STORAGE_KEY, trimmed);
    }
  } catch {
    // ignore storage quota / privacy mode
  }
}

export function normalizeMpServerUrl(raw: string): { url: string | null; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { url: null };
  let parsed: URL;
  try {
    const withProto = /^wss?:\/\//i.test(trimmed)
      ? trimmed
      : /^https?:\/\//i.test(trimmed)
      ? trimmed.replace(/^http/i, 'ws')
      : `wss://${trimmed}`;
    parsed = new URL(withProto);
  } catch {
    return { url: null, error: 'Enter a valid server address (e.g. wss://your-server.example.com/ws).' };
  }
  if (parsed.protocol !== 'wss:' && parsed.protocol !== 'ws:') {
    return { url: null, error: 'Server URL must use wss:// or ws:// protocol.' };
  }
  if (typeof window !== 'undefined' && window.location.protocol === 'https:' && parsed.protocol === 'ws:') {
    return { url: null, error: 'Secure HTTPS sites require a wss:// server URL.' };
  }
  if (!parsed.pathname || parsed.pathname === '/') {
    parsed.pathname = '/ws';
  }
  return { url: parsed.toString() };
}

export function resolveMpServerUrl(customUrl?: string): MpServerResolution {
  const staticHost = isStaticHosting();
  const rawCustom = (customUrl ?? loadSavedMpServerUrl()).trim();
  if (rawCustom) {
    const norm = normalizeMpServerUrl(rawCustom);
    if (norm.url) {
      return { url: norm.url, source: 'custom', isStaticHost: staticHost };
    }
  }

  const envUrl = String(import.meta.env.VITE_MP_SERVER_URL ?? '').trim();
  if (envUrl) {
    const norm = normalizeMpServerUrl(envUrl);
    if (norm.url) {
      return { url: norm.url, source: 'env', isStaticHost: staticHost };
    }
  }

  if (staticHost || typeof window === 'undefined') {
    return { url: null, source: 'none', isStaticHost: true };
  }

  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return {
    url: `${proto}//${window.location.host}/ws`,
    source: 'same_host',
    isStaticHost: false,
  };
}

export interface NetworkCallbacks {
  onRoomJoined: (room: RoomState, selfPlayerId: string, token: string) => void;
  onRoomState: (room: RoomState) => void;
  onSnapshot: (snapshot: MatchSnapshot, room?: RoomState) => void;
  onError: (error: string) => void;
  onCmdError?: (error: string) => void;
  onStatus: (connected: boolean) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private cb: NetworkCallbacks;
  private token = '';
  private roomCode: string | null = null;
  private intentionalClose = false;
  private reconnectTimer: number | null = null;
  private activeUrl: string | null = null;

  constructor(cb: NetworkCallbacks) {
    this.cb = cb;
  }

  connect(overrideUrl?: string): Promise<void> {
    this.intentionalClose = false;
    const resolution = resolveMpServerUrl(overrideUrl);
    if (!resolution.url) {
      this.cb.onStatus(false);
      return Promise.reject(
        new Error('No multiplayer server is configured on this static host.')
      );
    }

    if (
      this.ws &&
      this.ws.readyState === WebSocket.OPEN &&
      this.activeUrl === resolution.url
    ) {
      return Promise.resolve();
    }

    if (this.ws && this.activeUrl !== resolution.url) {
      this.disconnect();
      this.intentionalClose = false;
    }

    const url = resolution.url;
    this.activeUrl = url;

    return new Promise((resolve, reject) => {
      let settled = false;
      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch {
        this.cb.onStatus(false);
        reject(new Error('Invalid multiplayer server URL.'));
        return;
      }
      this.ws = ws;

      const timeoutId = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            ws.close();
          } catch {
            // ignore
          }
          this.cb.onStatus(false);
          reject(new Error('Connection timed out reaching multiplayer server.'));
        }
      }, 6500);

      ws.onopen = () => {
        clearTimeout(timeoutId);
        settled = true;
        this.cb.onStatus(true);
        if (this.roomCode && this.token) {
          ws.send(JSON.stringify({ type: 'room:join', code: this.roomCode, token: this.token }));
        }
        resolve();
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
          if (msg.type === 'welcome') {
            if (typeof msg.token === 'string' && !this.token) this.token = msg.token;
          } else if (msg.type === 'room:joined') {
            const room = msg.room as RoomState;
            this.roomCode = room.code;
            this.token = String(msg.token || this.token);
            this.cb.onRoomJoined(room, String(msg.selfPlayerId), this.token);
          } else if (msg.type === 'room:state') {
            this.cb.onRoomState(msg.room as RoomState);
          } else if (msg.type === 'match:snapshot') {
            this.cb.onSnapshot(msg.snapshot as MatchSnapshot, msg.room as RoomState | undefined);
          } else if (msg.type === 'room:error') {
            this.cb.onError(String(msg.error || 'Connection error'));
          } else if (msg.type === 'cmd:error') {
            this.cb.onCmdError?.(String(msg.error || 'Action unavailable'));
          }
        } catch {
          // ignore malformed packet
        }
      };

      ws.onerror = () => {
        clearTimeout(timeoutId);
        this.cb.onStatus(false);
        if (!settled) {
          settled = true;
          reject(new Error('WebSocket connection failed'));
        }
      };

      ws.onclose = () => {
        clearTimeout(timeoutId);
        this.cb.onStatus(false);
        if (!settled) {
          settled = true;
          reject(new Error('Unable to reach multiplayer server.'));
        }
        if (!this.intentionalClose && this.roomCode) {
          this.reconnectTimer = window.setTimeout(() => {
            this.connect(this.activeUrl ?? undefined).catch(() => {});
          }, 1800);
        }
      };
    });
  }

  private send(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  createRoom(name: string, archetypeId: ArchetypeId, victoryTarget: number, flagDesign?: FlagDesign): void {
    this.send({ type: 'room:create', name, archetypeId, victoryTarget, flagDesign });
  }

  joinRoom(code: string, name: string, archetypeId: ArchetypeId, flagDesign?: FlagDesign): void {
    this.send({ type: 'room:join', code: code.toUpperCase(), name, archetypeId, flagDesign });
  }

  updatePlayer(patch: { archetypeId?: ArchetypeId; ready?: boolean; name?: string; flagDesign?: FlagDesign }): void {
    this.send({ type: 'room:update_player', ...patch });
  }

  addBot(): void {
    this.send({ type: 'room:add_bot' });
  }

  removeBot(botId: string): void {
    this.send({ type: 'room:remove_bot', botId });
  }

  startMatch(): void {
    this.send({ type: 'room:start' });
  }

  rematch(): void {
    this.send({ type: 'room:rematch' });
  }

  sendCommand(command: CommandPayload): void {
    this.send({ type: 'cmd', command });
  }

  disconnect(): void {
    this.intentionalClose = true;
    this.roomCode = null;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
    this.activeUrl = null;
  }
}
