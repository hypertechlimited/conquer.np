import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import {
  ARCHETYPE_LIST,
  BUILDING_DEFS,
  CONSTITUTIONAL_REFORM_LIST,
  POLICY_LIST,
  PROVINCE_BLUEPRINTS,
  RIVAL_BOT_NAMES,
  UNIT_DEFS,
  UPGRADE_DEFS,
} from './src/game/config';
import { stepBots } from './src/game/ai';
import { applyCommand, createMatchState, stepSimulation } from './src/game/simulation';
import type {
  ArchetypeId,
  BuildingType,
  CommandPayload,
  ConstitutionalReformId,
  DebateChoiceStyle,
  FlagDesign,
  FlagPattern,
  MatchSnapshot,
  PartySymbol,
  PolicyId,
  ProvinceId,
  RoomPlayer,
  RoomState,
  TreatyType,
  UnitType,
  UpgradeId,
} from './src/game/types';

const VALID_PATTERNS: FlagPattern[] = ['pennant', 'bicolor', 'tricolor', 'stripes', 'chevron'];
const VALID_SYMBOLS: PartySymbol[] = ['sun', 'lotus', 'mountain', 'diamond', 'kettle', 'megaphone', 'drum', 'marigold'];
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const SERVER_BOT_FLAGS: FlagDesign[] = [
  { primaryHex: '#2364a8', accentHex: '#f5f2eb', pattern: 'chevron', symbol: 'mountain' },
  { primaryHex: '#2a8c64', accentHex: '#f4c84d', pattern: 'tricolor', symbol: 'kettle' },
  { primaryHex: '#d98b24', accentHex: '#19222d', pattern: 'stripes', symbol: 'drum' },
  { primaryHex: '#7c3ea0', accentHex: '#7ce0a8', pattern: 'bicolor', symbol: 'megaphone' },
];

function sanitizeFlagDesign(raw: unknown, fallbackPrimary = '#c93f32'): FlagDesign {
  const obj = raw && typeof raw === 'object' ? (raw as Partial<FlagDesign>) : {};
  const pattern: FlagPattern = VALID_PATTERNS.includes(obj.pattern as FlagPattern) ? (obj.pattern as FlagPattern) : 'pennant';
  const symbol: PartySymbol = VALID_SYMBOLS.includes(obj.symbol as PartySymbol) ? (obj.symbol as PartySymbol) : 'sun';
  const primaryHex = typeof obj.primaryHex === 'string' && HEX_COLOR_RE.test(obj.primaryHex) ? obj.primaryHex : fallbackPrimary;
  const accentHex = typeof obj.accentHex === 'string' && HEX_COLOR_RE.test(obj.accentHex) ? obj.accentHex : '#f4c84d';
  return { primaryHex, accentHex, pattern, symbol };
}

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';
const TICK_MS = 100; // 10 Hz authoritative game simulation
const MAX_ROOMS = 60;
const STALE_ROOM_MS = 15 * 60 * 1000;

interface ConnectedClient {
  ws: WebSocket;
  playerId: string;
  token: string;
  roomCode: string | null;
  msgTimestamps: number[];
}

interface ServerRoom {
  code: string;
  hostPlayerId: string;
  phase: 'lobby' | 'active' | 'ended';
  players: Array<RoomPlayer & { token: string }>;
  maxPlayers: number;
  victoryTarget: number;
  match: MatchSnapshot | null;
  lastActivityAt: number;
}

const rooms = new Map<string, ServerRoom>();
const clients = new Map<WebSocket, ConnectedClient>();

function randomRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return rooms.has(code) ? randomRoomCode() : code;
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Campaigner';
  const cleaned = raw.replace(/[<>"'&]/g, '').trim().slice(0, 20);
  return cleaned || 'Campaigner';
}

const VALID_BUILDINGS = new Set<string>(Object.keys(BUILDING_DEFS));
const VALID_UNITS = new Set<string>(Object.keys(UNIT_DEFS));
const VALID_UPGRADES = new Set<string>(Object.keys(UPGRADE_DEFS));
const VALID_POLICIES = new Set<string>(POLICY_LIST);
const VALID_REFORMS = new Set<string>(CONSTITUTIONAL_REFORM_LIST);
const VALID_PROVINCES = new Set<string>(PROVINCE_BLUEPRINTS.map((p) => p.id));
const VALID_ORDER_ACTIONS = new Set<string>(['move', 'gather', 'build', 'debate', 'escort']);
const MAX_COORD = 75;

function safeId(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (trimmed.length === 0 || trimmed.length > 64) return null;
  return trimmed;
}

function safeIdArray(val: unknown, maxLen: number): string[] | null {
  if (!Array.isArray(val)) return null;
  const out: string[] = [];
  for (let i = 0; i < Math.min(val.length, maxLen); i++) {
    const id = safeId(val[i]);
    if (id) out.push(id);
  }
  return out;
}

function safeCoord(val: unknown): number | null {
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  return Math.max(-MAX_COORD, Math.min(MAX_COORD, n));
}

function validateCommand(raw: Record<string, unknown>, factionId: string): CommandPayload | null {
  const kind = raw.kind;
  if (typeof kind !== 'string') return null;

  switch (kind) {
    case 'order': {
      const unitIds = safeIdArray(raw.unitIds, 40);
      const action = typeof raw.action === 'string' && VALID_ORDER_ACTIONS.has(raw.action) ? raw.action : null;
      const x = safeCoord(raw.x);
      const z = safeCoord(raw.z);
      if (!unitIds || unitIds.length === 0 || !action || x === null || z === null) return null;
      const targetId = raw.targetId !== undefined ? safeId(raw.targetId) ?? undefined : undefined;
      return {
        kind: 'order',
        factionId,
        unitIds,
        action: action as 'move' | 'gather' | 'build' | 'debate' | 'escort',
        x,
        z,
        targetId,
      };
    }
    case 'fortify': {
      const buildingId = safeId(raw.buildingId);
      if (!buildingId) return null;
      return { kind: 'fortify', factionId, buildingId };
    }
    case 'build': {
      const buildingType = typeof raw.buildingType === 'string' && VALID_BUILDINGS.has(raw.buildingType) ? raw.buildingType : null;
      const x = safeCoord(raw.x);
      const z = safeCoord(raw.z);
      const builderIds = safeIdArray(raw.builderIds ?? [], 8) ?? [];
      if (!buildingType || x === null || z === null) return null;
      return { kind: 'build', factionId, buildingType: buildingType as BuildingType, x, z, builderIds };
    }
    case 'train': {
      const buildingId = safeId(raw.buildingId);
      const unitType = typeof raw.unitType === 'string' && VALID_UNITS.has(raw.unitType) ? raw.unitType : null;
      if (!buildingId || !unitType) return null;
      return { kind: 'train', factionId, buildingId, unitType: unitType as UnitType };
    }
    case 'upgrade': {
      const buildingId = safeId(raw.buildingId);
      const upgradeId = typeof raw.upgradeId === 'string' && VALID_UPGRADES.has(raw.upgradeId) ? raw.upgradeId : null;
      if (!buildingId || !upgradeId) return null;
      return { kind: 'upgrade', factionId, buildingId, upgradeId: upgradeId as UpgradeId };
    }
    case 'policy': {
      const policyId = typeof raw.policyId === 'string' && VALID_POLICIES.has(raw.policyId) ? raw.policyId : null;
      if (!policyId) return null;
      return { kind: 'policy', factionId, policyId: policyId as PolicyId };
    }
    case 'constitutional_reform': {
      const reformId = typeof raw.reformId === 'string' && VALID_REFORMS.has(raw.reformId) ? raw.reformId : null;
      if (!reformId) return null;
      return { kind: 'constitutional_reform', factionId, reformId: reformId as ConstitutionalReformId };
    }
    case 'referendum_lobby': {
      const provinceId = typeof raw.provinceId === 'string' && VALID_PROVINCES.has(raw.provinceId) ? raw.provinceId : null;
      const stance = raw.stance === 'yes' || raw.stance === 'no' ? raw.stance : null;
      if (!provinceId || !stance) return null;
      return { kind: 'referendum_lobby', factionId, provinceId: provinceId as ProvinceId, stance };
    }
    case 'convoy_repair': {
      const convoyId = safeId(raw.convoyId);
      if (!convoyId) return null;
      return { kind: 'convoy_repair', factionId, convoyId };
    }
    case 'broadcast_surge':
      return { kind: 'broadcast_surge', factionId };
    case 'rally_boost': {
      const provinceId = typeof raw.provinceId === 'string' && VALID_PROVINCES.has(raw.provinceId) ? raw.provinceId : null;
      if (!provinceId) return null;
      return { kind: 'rally_boost', factionId, provinceId: provinceId as ProvinceId };
    }
    case 'dilemma': {
      const dilemmaId = safeId(raw.dilemmaId);
      const choice = raw.choice === 'a' || raw.choice === 'b' ? raw.choice : null;
      if (!dilemmaId || !choice) return null;
      return { kind: 'dilemma', factionId, dilemmaId, choice };
    }
    case 'scandal': {
      const scandalId = safeId(raw.scandalId);
      const choice = raw.choice === 'funds' || raw.choice === 'apology' || raw.choice === 'deflect' ? raw.choice : null;
      if (!scandalId || !choice) return null;
      return { kind: 'scandal', factionId, scandalId, choice };
    }
    case 'debate_answer': {
      const debateId = safeId(raw.debateId);
      const choiceStyle =
        raw.choiceStyle === 'facts' || raw.choiceStyle === 'wit' || raw.choiceStyle === 'promise' ? raw.choiceStyle : null;
      if (!debateId || !choiceStyle) return null;
      return { kind: 'debate_answer', factionId, debateId, choiceStyle: choiceStyle as DebateChoiceStyle };
    }
    case 'diplomacy_propose': {
      const targetFactionId = safeId(raw.targetFactionId);
      const treatyType = raw.treatyType === 'nap' || raw.treatyType === 'coalition' ? raw.treatyType : null;
      if (!targetFactionId || !treatyType) return null;
      return { kind: 'diplomacy_propose', factionId, targetFactionId, treatyType: treatyType as TreatyType };
    }
    case 'diplomacy_respond': {
      const proposalId = safeId(raw.proposalId);
      if (!proposalId || typeof raw.accept !== 'boolean') return null;
      return { kind: 'diplomacy_respond', factionId, proposalId, accept: raw.accept };
    }
    case 'diplomacy_break': {
      const treatyId = safeId(raw.treatyId);
      if (!treatyId) return null;
      return { kind: 'diplomacy_break', factionId, treatyId };
    }
    case 'diplomacy_trade': {
      const targetFactionId = safeId(raw.targetFactionId);
      const direction =
        raw.direction === 'funds_to_goodwill' || raw.direction === 'goodwill_to_funds' ? raw.direction : null;
      if (!targetFactionId || !direction) return null;
      return { kind: 'diplomacy_trade', factionId, targetFactionId, direction };
    }
    case 'speech': {
      const slot = raw.slot === 's1' || raw.slot === 's2' ? raw.slot : null;
      if (!slot) return null;
      const x = raw.x !== undefined ? safeCoord(raw.x) ?? undefined : undefined;
      const z = raw.z !== undefined ? safeCoord(raw.z) ?? undefined : undefined;
      return { kind: 'speech', factionId, slot, x, z };
    }
    case 'rally': {
      const buildingId = safeId(raw.buildingId);
      const x = safeCoord(raw.x);
      const z = safeCoord(raw.z);
      if (!buildingId || x === null || z === null) return null;
      return { kind: 'rally', factionId, buildingId, x, z };
    }
    case 'ping': {
      const x = safeCoord(raw.x);
      const z = safeCoord(raw.z);
      if (x === null || z === null) return null;
      return { kind: 'ping', factionId, x, z };
    }
    default:
      return null;
  }
}

function isValidArchetype(val: unknown): val is ArchetypeId {
  return typeof val === 'string' && ARCHETYPE_LIST.includes(val as ArchetypeId);
}

function serializeRoom(room: ServerRoom, includeMatch = false): RoomState {
  return {
    code: room.code,
    hostPlayerId: room.hostPlayerId,
    phase: room.phase,
    players: room.players.map(({ token: _t, ...pub }) => pub),
    maxPlayers: room.maxPlayers,
    victoryTarget: room.victoryTarget,
    match: includeMatch && room.match ? room.match : undefined,
  };
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: ServerRoom, payload: unknown): void {
  const raw = JSON.stringify(payload);
  for (const c of clients.values()) {
    if (c.roomCode === room.code && c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(raw);
    }
  }
}

function checkRateLimit(c: ConnectedClient): boolean {
  const now = Date.now();
  c.msgTimestamps = c.msgTimestamps.filter((t) => now - t < 1000);
  if (c.msgTimestamps.length >= 35) return false;
  c.msgTimestamps.push(now);
  return true;
}

function assignFreeColor(room: ServerRoom): number {
  const used = new Set(room.players.map((p) => p.colorIndex));
  for (let i = 0; i < 4; i++) {
    if (!used.has(i)) return i;
  }
  return room.players.length % 4;
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 32 * 1024,
  });

  wss.on('connection', (ws) => {
    const client: ConnectedClient = {
      ws,
      playerId: `p_${crypto.randomBytes(6).toString('hex')}`,
      token: crypto.randomBytes(16).toString('hex'),
      roomCode: null,
      msgTimestamps: [],
    };
    clients.set(ws, client);
    sendJson(ws, { type: 'welcome', playerId: client.playerId, token: client.token });

    ws.on('message', (data) => {
      if (!checkRateLimit(client)) {
        sendJson(ws, { type: 'room:error', error: 'Too many requests' });
        return;
      }
      let msg: Record<string, unknown>;
      try {
        const parsed = JSON.parse(String(data));
        if (!parsed || typeof parsed !== 'object') return;
        msg = parsed as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'room:create') {
        if (rooms.size >= MAX_ROOMS) {
          sendJson(ws, { type: 'room:error', error: 'Server room limit reached' });
          return;
        }
        const code = randomRoomCode();
        const name = sanitizeName(msg.name);
        const archetypeId: ArchetypeId = isValidArchetype(msg.archetypeId) ? msg.archetypeId : 'builder';
        const victoryTarget = [3, 4, 5].includes(Number(msg.victoryTarget)) ? Number(msg.victoryTarget) : 5;

        const room: ServerRoom = {
          code,
          hostPlayerId: client.playerId,
          phase: 'lobby',
          players: [
            {
              playerId: client.playerId,
              token: client.token,
              name,
              archetypeId,
              colorIndex: 0,
              flagDesign: sanitizeFlagDesign(msg.flagDesign, '#c93f32'),
              ready: true,
              isHost: true,
              isBot: false,
              connected: true,
            },
          ],
          maxPlayers: 4,
          victoryTarget,
          match: null,
          lastActivityAt: Date.now(),
        };
        rooms.set(code, room);
        client.roomCode = code;
        sendJson(ws, { type: 'room:joined', room: serializeRoom(room), selfPlayerId: client.playerId, token: client.token });
        return;
      }

      if (type === 'room:join') {
        const code = String(msg.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (!/^[A-Z0-9]{4}$/.test(code)) {
          sendJson(ws, { type: 'room:error', error: 'Enter a valid 4-character room code.' });
          return;
        }
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'room:error', error: `Room ${code} not found.` });
          return;
        }
        room.lastActivityAt = Date.now();

        // Check reconnection via token
        const resumeToken = typeof msg.token === 'string' ? msg.token : '';
        const existing = resumeToken ? room.players.find((p) => p.token === resumeToken && !p.isBot) : undefined;
        if (existing) {
          existing.connected = true;
          client.playerId = existing.playerId;
          client.token = existing.token;
          client.roomCode = code;
          if (room.match) {
            const fac = room.match.factions.find((f) => f.id === existing.playerId);
            if (fac) fac.connected = true;
          }
          sendJson(ws, {
            type: 'room:joined',
            room: serializeRoom(room, true),
            selfPlayerId: existing.playerId,
            token: existing.token,
          });
          broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
          return;
        }

        if (room.phase !== 'lobby') {
          sendJson(ws, { type: 'room:error', error: 'Match already in progress.' });
          return;
        }
        if (room.players.length >= room.maxPlayers) {
          sendJson(ws, { type: 'room:error', error: 'Room is full (4/4).' });
          return;
        }

        const name = sanitizeName(msg.name);
        const archetypeId: ArchetypeId = isValidArchetype(msg.archetypeId) ? msg.archetypeId : 'organizer';
        const colorIndex = assignFreeColor(room);
        room.players.push({
          playerId: client.playerId,
          token: client.token,
          name,
          archetypeId,
          colorIndex,
          flagDesign: sanitizeFlagDesign(msg.flagDesign, SERVER_BOT_FLAGS[colorIndex % SERVER_BOT_FLAGS.length].primaryHex),
          ready: false,
          isHost: false,
          isBot: false,
          connected: true,
        });
        client.roomCode = code;
        sendJson(ws, { type: 'room:joined', room: serializeRoom(room), selfPlayerId: client.playerId, token: client.token });
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
        return;
      }

      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      room.lastActivityAt = Date.now();

      if (type === 'room:update_player') {
        const p = room.players.find((pl) => pl.playerId === client.playerId);
        if (!p || room.phase !== 'lobby') return;
        if (isValidArchetype(msg.archetypeId)) p.archetypeId = msg.archetypeId;
        if (typeof msg.ready === 'boolean') p.ready = msg.ready;
        if (typeof msg.name === 'string') p.name = sanitizeName(msg.name);
        if (msg.flagDesign !== undefined) p.flagDesign = sanitizeFlagDesign(msg.flagDesign, p.flagDesign?.primaryHex);
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
        return;
      }

      if (type === 'room:add_bot') {
        if (room.hostPlayerId !== client.playerId || room.phase !== 'lobby') return;
        if (room.players.length >= room.maxPlayers) return;
        const botIdx = room.players.filter((p) => p.isBot).length;
        const colorIndex = assignFreeColor(room);
        room.players.push({
          playerId: `bot_${crypto.randomBytes(4).toString('hex')}`,
          token: '',
          name: RIVAL_BOT_NAMES[botIdx % RIVAL_BOT_NAMES.length],
          archetypeId: ARCHETYPE_LIST[(room.players.length + 1) % ARCHETYPE_LIST.length],
          colorIndex,
          flagDesign: SERVER_BOT_FLAGS[botIdx % SERVER_BOT_FLAGS.length],
          ready: true,
          isHost: false,
          isBot: true,
          connected: true,
        });
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
        return;
      }

      if (type === 'room:remove_bot') {
        if (room.hostPlayerId !== client.playerId || room.phase !== 'lobby') return;
        const botId = String(msg.botId || '');
        room.players = room.players.filter((p) => !(p.isBot && p.playerId === botId));
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
        return;
      }

      if (type === 'room:start') {
        if (room.hostPlayerId !== client.playerId || room.phase !== 'lobby') return;
        if (room.players.length < 2) {
          sendJson(ws, { type: 'room:error', error: 'Add at least 1 more player or AI bot to start.' });
          return;
        }
        room.phase = 'active';
        room.match = createMatchState({
          matchId: `m_${room.code}_${Date.now()}`,
          mode: 'multiplayer',
          victoryTarget: room.victoryTarget,
          factions: room.players.map((p) => ({
            id: p.playerId,
            name: p.name,
            archetypeId: p.archetypeId,
            colorIndex: p.colorIndex,
            flagDesign: p.flagDesign,
            isHuman: !p.isBot,
            isBot: p.isBot,
            difficulty: p.isBot ? 'standard' : undefined,
          })),
        });
        broadcastRoom(room, { type: 'match:snapshot', snapshot: room.match, room: serializeRoom(room) });
        return;
      }

      if (type === 'room:rematch') {
        if (room.hostPlayerId !== client.playerId || room.phase !== 'ended') return;
        room.phase = 'lobby';
        room.match = null;
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
        return;
      }

      if (type === 'match:sync_request') {
        if (room.match) {
          sendJson(ws, { type: 'match:snapshot', snapshot: room.match, room: serializeRoom(room) });
        }
        return;
      }

      if (type === 'cmd' && room.phase === 'active' && room.match) {
        const rawCmd = msg.command as Record<string, unknown> | undefined;
        if (!rawCmd || typeof rawCmd !== 'object') return;
        // Authoritatively validate schema/bounds and bind factionId to the authenticated socket
        const cmd = validateCommand(rawCmd, client.playerId);
        if (!cmd) {
          sendJson(ws, { type: 'cmd:error', error: 'Invalid command payload' });
          return;
        }
        const res = applyCommand(room.match, cmd);
        if (!res.ok && res.error) {
          sendJson(ws, { type: 'cmd:error', error: res.error });
        }
        return;
      }
    });

    ws.on('close', () => {
      clients.delete(ws);
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const p = room.players.find((pl) => pl.playerId === client.playerId);
      if (p) {
        p.connected = false;
        if (room.match) {
          const fac = room.match.factions.find((f) => f.id === p.playerId);
          if (fac) fac.connected = false;
        }
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
      }
    });
  });

  // Authoritative 10 Hz tick loop for active multiplayer rooms
  setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      const anyConnected = room.players.some((p) => !p.isBot && p.connected);
      if (!anyConnected && now - room.lastActivityAt > STALE_ROOM_MS) {
        rooms.delete(code);
        continue;
      }
      if (room.phase === 'active' && room.match) {
        try {
          stepSimulation(room.match, TICK_MS / 1000);
          stepBots(room.match);
          broadcastRoom(room, { type: 'match:snapshot', snapshot: room.match });
          if (room.match.phase === 'ended') {
            room.phase = 'ended';
            broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
          }
        } catch (err) {
          console.error(`Simulation error in room ${code}:`, err);
        }
      }
    }
  }, TICK_MS);

  // Mount Vite middleware in dev, static dist in prod
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Ballot of the Peaks server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server boot failed:', err);
  process.exit(1);
});
