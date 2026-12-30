import type { ArchetypeId, CommandPayload, FlagDesign, MatchSnapshot, RoomState } from './types';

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

  constructor(cb: NetworkCallbacks) {
    this.cb = cb;
  }

  connect(): Promise<void> {
    this.intentionalClose = false;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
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
        this.cb.onStatus(false);
        reject(new Error('WebSocket connection failed'));
      };

      ws.onclose = () => {
        this.cb.onStatus(false);
        if (!this.intentionalClose && this.roomCode) {
          this.reconnectTimer = window.setTimeout(() => {
            this.connect().catch(() => {});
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
  }
}
