import {
  ARCHETYPES,
  BREAK_TREATY_PENALTY_GW,
  BROADCAST_SURGE_COOLDOWN_SEC,
  BROADCAST_SURGE_COST_INFLUENCE,
  BUILDING_DEFS,
  BUNKER_TIER_BUILD_SEC,
  BUNKER_TIER_COSTS,
  BUNKER_TIER_COVER_MULT,
  BUNKER_TIER_HP_MULT,
  CONSTITUTIONAL_REFORM_DEFS,
  CONVOY_AUTO_REPAIR_SEC,
  CONVOY_BLIZZARD_BREAKDOWN_CHANCE_PER_SEC,
  CONVOY_REPAIR_COST,
  DAY_CYCLE_DURATION_SEC,
  DILEMMA_EVENTS,
  FACTION_PALETTE,
  HIGH_GROUND_ELEV_DELTA,
  NAP_DURATION_SEC,
  POLICY_DEFS,
  PROVINCE_BLUEPRINTS,
  RALLY_BOOST_COOLDOWN_SEC,
  RALLY_BOOST_COST_GOODWILL,
  REFERENDUM_COOLDOWN_SEC,
  REFERENDUM_DURATION_SEC,
  REFERENDUM_LOBBY_COST,
  SANDBAG_COVER_RADIUS,
  SATIRICAL_EVENTS,
  SCANDAL_EVENTS,
  STORM_SHELTER_RADIUS,
  TOWN_HALL_PROMPTS,
  TRADE_COOLDOWN_SEC,
  TRADE_FUNDS_AMOUNT,
  TRADE_GOODWILL_AMOUNT,
  BRIDGE_SECURITY_RADIUS,
  TRENCH_FIRE_ARC_BONUS_MULT,
  TRENCH_FIRE_ARC_HALF_ANGLE,
  TRENCH_LINK_COVER_HALF_WIDTH,
  TRENCH_LINK_MAX_DIST,
  TRENCH_SUPPRESSIVE_VOLLEY_MIN_UNITS,
  TRENCH_VOLLEY_COOLDOWN_MULT,
  TRENCH_VOLLEY_SUPPRESSION_BONUS,
  UNIT_DEFS,
  UNIT_VISION_RANGE,
  UPGRADE_DEFS,
  WATCH_POST_INTEL_RADIUS,
  WATCH_POST_RECON_CONE_HALF_ANGLE,
  WATCH_POST_RECON_RANGE,
  WATCH_POST_TOWER_LINK_RADIUS,
} from './config';
import { BRIDGE_CROSSINGS, CAPTURE_RADIUS, START_FLATS, clampToPlayable, groundHeightAt } from './terrainMath';
import type {
  ArchetypeId,
  BuildingState,
  BuildingType,
  CampaignMission,
  CommandPayload,
  ConstitutionalReformId,
  DebateChoiceStyle,
  Difficulty,
  FactionState,
  FlagDesign,
  GameMode,
  HeadlineCategory,
  MatchSnapshot,
  PolicyId,
  ProvinceId,
  ResourceBag,
  ResourceNode,
  ResourceType,
  TreatyRecord,
  TrenchLink,
  UnitStateObj,
  UnitType,
  WeatherType,
} from './types';

export interface CreateFactionInput {
  id: string;
  name: string;
  archetypeId: ArchetypeId;
  colorIndex: number;
  flagDesign?: FlagDesign;
  isHuman: boolean;
  isBot: boolean;
  difficulty?: Difficulty;
  startX?: number;
  startZ?: number;
  initialProvince?: ProvinceId;
  startingResources?: ResourceBag;
}

export interface CreateMatchOptions {
  matchId: string;
  mode: GameMode;
  victoryTarget: number;
  factions: CreateFactionInput[];
  mission?: CampaignMission;
}

const MAJORITY_HOLD_REQUIRED = 20;
const MAX_HEADLINES = 14;
const MAX_EVENTS = 64;
const WEATHER_DURATION_SEC = 36;
const WEATHER_FORECAST_LEAD_SEC = 14;
const WEATHER_ORDER: WeatherType[] = ['clear', 'monsoon', 'blizzard', 'heatwave', 'flash_flood'];
const BLIZZARD_PROVINCES: ProvinceId[] = ['karnali', 'gandaki'];
const FLOOD_PROVINCES: ProvinceId[] = ['karnali', 'gandaki', 'bagmati'];
const STORM_ZONE_RADIUS = 14.5;
const CONVOY_INTERVAL_TICKS = 140; // ~14s between automated dispatches
const MAX_CONVOYS_PER_FACTION = 2;

function canAfford(bag: ResourceBag, cost: ResourceBag): boolean {
  return (
    bag.funds >= cost.funds &&
    bag.materials >= cost.materials &&
    bag.goodwill >= cost.goodwill
  );
}

function spend(bag: ResourceBag, cost: ResourceBag): void {
  bag.funds -= cost.funds;
  bag.materials -= cost.materials;
  bag.goodwill -= cost.goodwill;
}

function dist(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(bx - ax, bz - az);
}

function hasPolicy(f: FactionState | undefined, id: PolicyId): boolean {
  return Boolean(f && f.policies.includes(id));
}

function hasReform(f: FactionState | undefined, id: ConstitutionalReformId): boolean {
  return Boolean(f && f.constitutionalReform === id);
}

function isUnitInActiveStorm(state: MatchSnapshot, x: number, z: number): 'none' | 'blizzard' | 'flash_flood' {
  if (state.weather !== 'blizzard' && state.weather !== 'flash_flood') return 'none';
  if (state.weather === 'blizzard' && z < -8) return 'blizzard';
  for (const pid of state.activeStormProvinceIds) {
    const p = state.provinces.find((pr) => pr.id === pid);
    if (p && dist(x, z, p.x, p.z) <= STORM_ZONE_RADIUS) {
      return state.weather;
    }
  }
  return 'none';
}

function isPointSheltered(state: MatchSnapshot, factionId: string, x: number, z: number): boolean {
  for (const b of state.buildings) {
    if (b.type === 'storm_shelter' && b.progress >= 1 && b.factionId === factionId) {
      if (dist(x, z, b.x, b.z) <= STORM_SHELTER_RADIUS) return true;
    }
  }
  return false;
}

function pointToSegmentDist(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 0.0001) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function recalcTrenchLinks(state: MatchSnapshot): void {
  const links: TrenchLink[] = [];
  const ringsByFaction = new Map<string, BuildingState[]>();
  for (const b of state.buildings) {
    if (b.type === 'sandbag_ring' && b.progress >= 1) {
      const list = ringsByFaction.get(b.factionId);
      if (list) list.push(b);
      else ringsByFaction.set(b.factionId, [b]);
    }
  }
  for (const [factionId, rings] of ringsByFaction.entries()) {
    if (rings.length < 2) continue;
    const candidates: Array<{ a: BuildingState; b: BuildingState; d: number }> = [];
    for (let i = 0; i < rings.length; i++) {
      for (let j = i + 1; j < rings.length; j++) {
        const d = dist(rings[i].x, rings[i].z, rings[j].x, rings[j].z);
        if (d > 2.2 && d <= TRENCH_LINK_MAX_DIST) {
          candidates.push({ a: rings[i], b: rings[j], d });
        }
      }
    }
    candidates.sort((x, y) => x.d - y.d);
    const degree = new Map<string, number>();
    for (const c of candidates) {
      const da = degree.get(c.a.id) ?? 0;
      const db = degree.get(c.b.id) ?? 0;
      if (da >= 3 || db >= 3) continue;
      degree.set(c.a.id, da + 1);
      degree.set(c.b.id, db + 1);
      const idA = c.a.id < c.b.id ? c.a.id : c.b.id;
      const idB = c.a.id < c.b.id ? c.b.id : c.a.id;
      const bA = idA === c.a.id ? c.a : c.b;
      const bB = idA === c.a.id ? c.b : c.a;
      const tier = Math.min(bA.tier, bB.tier) as 1 | 2 | 3;
      links.push({
        id: `tl_${idA}_${idB}`,
        factionId,
        buildingAId: bA.id,
        buildingBId: bB.id,
        ax: bA.x,
        az: bA.z,
        bx: bB.x,
        bz: bB.z,
        tier,
      });
    }
  }
  state.trenchLinks = links;
}

function getCoverMitigationAt(
  state: MatchSnapshot,
  factionId: string,
  x: number,
  z: number
): { inCover: boolean; mitigation: number; tier: 0 | 1 | 2 | 3 } {
  let bestTier: 0 | 1 | 2 | 3 = 0;
  for (const b of state.buildings) {
    if (b.type === 'sandbag_ring' && b.progress >= 1 && b.factionId === factionId) {
      const rad = SANDBAG_COVER_RADIUS + (b.tier - 1) * 0.85;
      if (dist(x, z, b.x, b.z) <= rad && b.tier > bestTier) {
        bestTier = b.tier;
      }
    }
  }
  for (const tl of state.trenchLinks) {
    if (tl.factionId !== factionId) continue;
    if (pointToSegmentDist(x, z, tl.ax, tl.az, tl.bx, tl.bz) <= TRENCH_LINK_COVER_HALF_WIDTH) {
      if (tl.tier > bestTier) bestTier = tl.tier;
    }
  }
  if (bestTier === 0) return { inCover: false, mitigation: 1.0, tier: 0 };
  return { inCover: true, mitigation: BUNKER_TIER_COVER_MULT[bestTier], tier: bestTier };
}

function isPointInCover(state: MatchSnapshot, factionId: string, x: number, z: number): boolean {
  return getCoverMitigationAt(state, factionId, x, z).inCover;
}

export function isPointInDirectionalArc(
  originX: number,
  originZ: number,
  arcYaw: number,
  halfAngle: number,
  targetX: number,
  targetZ: number
): boolean {
  const dx = targetX - originX;
  const dz = targetZ - originZ;
  if (Math.hypot(dx, dz) < 0.05) return true;
  const angleToTarget = Math.atan2(dx, dz);
  return Math.abs(normalizeAngle(angleToTarget - arcYaw)) <= halfAngle;
}

export function getTrenchNetworkStatus(
  state: MatchSnapshot,
  factionId: string,
  x: number,
  z: number,
  fallbackYaw = 0
): { inNetwork: boolean; tier: 0 | 1 | 2 | 3; arcYaw: number; networkId: string | null } {
  let bestLink: typeof state.trenchLinks[number] | null = null;
  let bestDist = Infinity;

  for (const tl of state.trenchLinks) {
    if (tl.factionId !== factionId) continue;
    const dSeg = pointToSegmentDist(x, z, tl.ax, tl.az, tl.bx, tl.bz);
    if (dSeg <= TRENCH_LINK_COVER_HALF_WIDTH + 0.6 && dSeg < bestDist) {
      bestDist = dSeg;
      bestLink = tl;
    }
  }

  if (!bestLink) {
    // Also count units garrisoned inside a sandbag_ring that participates in a linked trench
    for (const b of state.buildings) {
      if (b.type !== 'sandbag_ring' || b.progress < 1 || b.factionId !== factionId) continue;
      const rad = SANDBAG_COVER_RADIUS + (b.tier - 1) * 0.85;
      if (dist(x, z, b.x, b.z) > rad) continue;
      const connected = state.trenchLinks.find(
        (tl) => tl.factionId === factionId && (tl.buildingAId === b.id || tl.buildingBId === b.id)
      );
      if (connected) {
        bestLink = connected;
        break;
      }
    }
  }

  if (!bestLink) {
    return { inNetwork: false, tier: 0, arcYaw: fallbackYaw, networkId: null };
  }

  // Compute perpendicular broadside yaw oriented toward the nearest rival (if nearby)
  const dx = bestLink.bx - bestLink.ax;
  const dz = bestLink.bz - bestLink.az;
  const perpA = Math.atan2(-dz, dx);
  const perpB = normalizeAngle(perpA + Math.PI);

  let nearestRival: UnitStateObj | null = null;
  let nearestD = 24;
  for (const ru of state.units) {
    if (ru.factionId === factionId || ru.state === 'retreating') continue;
    if (areTreatyAllied(state, factionId, ru.factionId)) continue;
    const d = dist(x, z, ru.x, ru.z);
    if (d < nearestD) {
      nearestD = d;
      nearestRival = ru;
    }
  }

  let arcYaw = perpA;
  if (nearestRival) {
    const rivalAng = Math.atan2(nearestRival.x - x, nearestRival.z - z);
    arcYaw =
      Math.abs(normalizeAngle(rivalAng - perpA)) <= Math.abs(normalizeAngle(rivalAng - perpB))
        ? perpA
        : perpB;
  } else {
    arcYaw =
      Math.abs(normalizeAngle(fallbackYaw - perpA)) <= Math.abs(normalizeAngle(fallbackYaw - perpB))
        ? perpA
        : perpB;
  }

  return {
    inNetwork: true,
    tier: bestLink.tier,
    arcYaw,
    networkId: bestLink.id,
  };
}

export interface ChokePointStatus {
  id: string;
  label: string;
  kind: 'bridge' | 'pass';
  x: number;
  z: number;
  status: 'secure' | 'vulnerable' | 'contested' | 'storm';
  fortifiedByFactionId: string | null;
}

const MOUNTAIN_PASS_CHOKES: Array<{ id: string; label: string; x: number; z: number }> = [
  { id: 'pass_west', label: 'Karnali Pass', x: -35, z: -4 },
  { id: 'pass_central', label: 'Gandaki Gorge', x: -18, z: -9 },
  { id: 'pass_east', label: 'Koshi Ridge', x: 26, z: 3 },
];

export function getChokePoints(state: MatchSnapshot, selfFactionId?: string): ChokePointStatus[] {
  const points: Array<{ id: string; label: string; kind: 'bridge' | 'pass'; x: number; z: number }> = [
    ...BRIDGE_CROSSINGS.map((b, i) => ({
      id: `bridge_${i}`,
      label: `River Bridge ${i + 1}`,
      kind: 'bridge' as const,
      x: b.x,
      z: b.z,
    })),
    ...MOUNTAIN_PASS_CHOKES.map((p) => ({ ...p, kind: 'pass' as const })),
  ];

  return points.map((pt) => {
    const fort = state.buildings.find(
      (b) =>
        b.progress >= 1 &&
        (b.type === 'sandbag_ring' || b.type === 'watch_post' || b.type === 'barricade') &&
        dist(b.x, b.z, pt.x, pt.z) <= BRIDGE_SECURITY_RADIUS
    );
    const activeStorm = state.provinces.some(
      (p) => p.stormEffect !== 'none' && dist(p.x, p.z, pt.x, pt.z) <= 18
    );
    const rivalNear = selfFactionId
      ? state.units.some(
          (u) =>
            u.factionId !== selfFactionId &&
            !areTreatyAllied(state, selfFactionId, u.factionId) &&
            u.state !== 'retreating' &&
            dist(u.x, u.z, pt.x, pt.z) <= 9.5
        )
      : false;
    const convoyThreat = state.convoys.some(
      (c) => (c.intercepted || c.brokenDown) && dist(c.x, c.z, pt.x, pt.z) <= 12
    );

    let status: ChokePointStatus['status'] = 'vulnerable';
    if (convoyThreat || rivalNear) {
      status = 'contested';
    } else if (activeStorm) {
      status = 'storm';
    } else if (fort && (!selfFactionId || fort.factionId === selfFactionId)) {
      status = 'secure';
    }

    return {
      ...pt,
      status,
      fortifiedByFactionId: fort?.factionId ?? null,
    };
  });
}

function isPointNearWatchPost(state: MatchSnapshot, factionId: string, x: number, z: number): boolean {
  for (const b of state.buildings) {
    if (b.type === 'watch_post' && b.progress >= 1 && b.factionId === factionId) {
      const rad = WATCH_POST_INTEL_RADIUS * (1 + (b.tier - 1) * 0.14);
      if (dist(x, z, b.x, b.z) <= rad) return true;
    }
  }
  return false;
}

function isTowerLinkedToWatchPost(state: MatchSnapshot, factionId: string, x: number, z: number): boolean {
  for (const b of state.buildings) {
    if (b.type === 'watch_post' && b.progress >= 1 && b.factionId === factionId) {
      const rad = WATCH_POST_TOWER_LINK_RADIUS * (1 + (b.tier - 1) * 0.12);
      if (dist(x, z, b.x, b.z) <= rad) return true;
    }
  }
  return false;
}

function isPointInWatchPostRecon(b: BuildingState, tx: number, tz: number): boolean {
  if (b.type !== 'watch_post' || b.progress < 1) return false;
  const d = dist(b.x, b.z, tx, tz);
  const closeOmni = WATCH_POST_INTEL_RADIUS * 0.65 * (1 + (b.tier - 1) * 0.12);
  if (d <= closeOmni) return true;
  const coneRange = WATCH_POST_RECON_RANGE * (1 + (b.tier - 1) * 0.18);
  if (d > coneRange) return false;
  const angleToTarget = Math.atan2(tx - b.x, tz - b.z);
  const halfAngle = WATCH_POST_RECON_CONE_HALF_ANGLE * (1 + (b.tier - 1) * 0.12);
  return Math.abs(normalizeAngle(angleToTarget - b.reconYaw)) <= halfAngle;
}

function isOnHighwayCorridor(z: number): boolean {
  return z > -14 && z < 11;
}

function getBuildingCostForFaction(faction: FactionState, type: BuildingType): ResourceBag {
  const base = BUILDING_DEFS[type].cost;
  if (hasReform(faction, 'federal_restructuring') && (type === 'storm_shelter' || type === 'tv_studio')) {
    return {
      funds: Math.round(base.funds * 0.7),
      materials: Math.round(base.materials * 0.7),
      goodwill: Math.round(base.goodwill * 0.7),
    };
  }
  return base;
}

export function getBroadcastSurgeCost(faction: FactionState): number {
  return hasReform(faction, 'executive_mandate')
    ? Math.round(BROADCAST_SURGE_COST_INFLUENCE * 1.25)
    : BROADCAST_SURGE_COST_INFLUENCE;
}

function computeMoodLabel(sentiment: number, contested: boolean): 'Energized' | 'Loyal' | 'Swinging' | 'Skeptical' | 'Discontent' {
  if (contested) return 'Swinging';
  if (sentiment >= 78) return 'Energized';
  if (sentiment >= 58) return 'Loyal';
  if (sentiment >= 40) return 'Swinging';
  if (sentiment >= 24) return 'Skeptical';
  return 'Discontent';
}

function pushFx(
  state: MatchSnapshot,
  type: MatchSnapshot['events'][number]['type'],
  x: number,
  z: number,
  colorHex: string,
  factionId: string,
  extra?: Partial<Pick<MatchSnapshot['events'][number], 'targetX' | 'targetZ' | 'radius' | 'text'>>
): void {
  state.events.push({
    id: state.nextFxId++,
    type,
    x,
    z,
    colorHex,
    factionId,
    createdAtSec: state.elapsedSec,
    ...extra,
  });
  if (state.events.length > MAX_EVENTS) {
    state.events.splice(0, state.events.length - MAX_EVENTS);
  }
}

function pushHeadline(
  state: MatchSnapshot,
  text: string,
  colorHex: string,
  category: HeadlineCategory = 'BREAKING'
): void {
  state.headlines.unshift({
    id: state.nextFxId++,
    category,
    text,
    colorHex,
    atSec: state.elapsedSec,
  });
  if (state.headlines.length > MAX_HEADLINES) {
    state.headlines.length = MAX_HEADLINES;
  }
}

export function getActiveTreaty(state: MatchSnapshot, a: string, b: string): TreatyRecord | undefined {
  return state.treaties.find(
    (t) => (t.factionA === a && t.factionB === b) || (t.factionA === b && t.factionB === a)
  );
}

export function areTreatyAllied(state: MatchSnapshot, a: string, b: string): boolean {
  if (a === b) return true;
  return Boolean(getActiveTreaty(state, a, b));
}

function getCoalitionGroup(state: MatchSnapshot, startId: string): FactionState[] {
  const visited = new Set<string>([startId]);
  const queue = [startId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const t of state.treaties) {
      if (t.type !== 'coalition') continue;
      const other = t.factionA === cur ? t.factionB : t.factionB === cur ? t.factionA : null;
      if (other && !visited.has(other)) {
        const fac = getFaction(state, other);
        if (fac && !fac.defeated) {
          visited.add(other);
          queue.push(other);
        }
      }
    }
  }
  return Array.from(visited)
    .map((id) => getFaction(state, id))
    .filter((f): f is FactionState => Boolean(f && !f.defeated));
}

function adjustTrust(state: MatchSnapshot, aId: string, bId: string, delta: number): void {
  const a = getFaction(state, aId);
  const b = getFaction(state, bId);
  if (a) a.trustMap[bId] = Math.max(-100, Math.min(100, (a.trustMap[bId] ?? 0) + delta));
  if (b) b.trustMap[aId] = Math.max(-100, Math.min(100, (b.trustMap[aId] ?? 0) + delta));
}

function applyScandalFallout(state: MatchSnapshot, faction: FactionState, sentimentLoss: number, loyaltyLoss: number): void {
  const mult = hasReform(faction, 'executive_mandate') ? 1.25 : 1;
  for (const p of state.provinces) {
    if (p.ownerFactionId === faction.id || p.capturingFactionId === faction.id) {
      p.sentiment = Math.max(10, p.sentiment - sentimentLoss * mult);
      p.loyalty = Math.max(0, p.loyalty - loyaltyLoss * mult);
    }
  }
}

function spawnUnit(
  state: MatchSnapshot,
  faction: FactionState,
  type: UnitType,
  x: number,
  z: number
): UnitStateObj {
  const def = UNIT_DEFS[type];
  const moraleBonus = faction.upgrades.includes('chai_supply') ? 1.2 : 1;
  const maxMorale = Math.round(def.maxMorale * moraleBonus);
  const clamped = clampToPlayable(x, z);
  const unit: UnitStateObj = {
    id: `u_${state.nextEntityId++}`,
    factionId: faction.id,
    type,
    x: clamped.x,
    z: clamped.z,
    vx: 0,
    vz: 0,
    yaw: 0,
    state: 'idle',
    morale: maxMorale,
    maxMorale,
    targetX: null,
    targetZ: null,
    targetId: null,
    carryType: null,
    carryAmount: 0,
    attackCooldown: 0,
    stunUntil: 0,
    buffUntil: 0,
    lastActionTick: state.tick,
    weatherHalted: false,
    sheltered: false,
    suppression: 0,
    inCover: false,
    highGround: false,
    nearWatchPost: false,
    escortConvoyId: null,
    spottedByFactionIds: [],
    inTrenchNetwork: false,
    trenchArcTier: 0,
    trenchVolleyCount: 0,
    fireArcYaw: 0,
  };
  state.units.push(unit);
  return unit;
}

function spawnBuilding(
  state: MatchSnapshot,
  faction: FactionState,
  type: BuildingType,
  x: number,
  z: number,
  complete: boolean
): BuildingState {
  const def = BUILDING_DEFS[type];
  const clamped = clampToPlayable(x, z);
  const maxHp = faction.archetypeId === 'builder' ? Math.round(def.maxHp * 1.2) : def.maxHp;
  const b: BuildingState = {
    id: `b_${state.nextEntityId++}`,
    factionId: faction.id,
    type,
    x: clamped.x,
    z: clamped.z,
    hp: complete ? maxHp : Math.round(maxHp * 0.2),
    maxHp,
    progress: complete ? 1 : 0.05,
    rallyX: clamped.x + (clamped.x < 0 ? 5.5 : -5.5),
    rallyZ: clamped.z + (clamped.z > 0 ? -4.0 : 4.0),
    trainQueue: [],
    upgradeInProgress: null,
    upgradeRemainingSec: 0,
    upgradeTotalSec: 0,
    tier: 1,
    tierUpgradeInProgress: false,
    tierUpgradeRemainingSec: 0,
    tierUpgradeTotalSec: 0,
    reconYaw: (state.nextEntityId * 1.1) % (Math.PI * 2),
  };
  state.buildings.push(b);
  return b;
}

function createResourceNodes(state: MatchSnapshot): ResourceNode[] {
  const nodes: ResourceNode[] = [];
  const add = (type: ResourceType, x: number, z: number, amount: number, label: string) => {
    nodes.push({
      id: `n_${state.nextEntityId++}`,
      type,
      x,
      z,
      remaining: amount,
      maxAmount: amount,
      label,
    });
  };

  START_FLATS.forEach((s, i) => {
    const dirX = s.x < 0 ? 1 : -1;
    const dirZ = s.z > 0 ? -1 : 1;
    add('funds', s.x + dirX * 8.5, s.z - dirZ * 1.5, 950, 'Local Co-op Bazaar');
    add('materials', s.x - dirX * 4.5, s.z - dirZ * 7.2, 950, 'Hill Timber Grove');
    add('goodwill', s.x + dirX * 5.2, s.z + dirZ * 6.4, 900, i % 2 === 0 ? 'Terraced Farm' : 'Festival Square');
  });

  add('funds', 4, 8, 1200, 'Valley Trade Market');
  add('funds', -11, 5, 1100, 'Highway Bazaar');
  add('funds', 27, 13, 1100, 'Eastern Haat');
  add('materials', -28, 3, 1200, 'Sal Forest Ridge');
  add('materials', 24, -10, 1200, 'Slate Quarry');
  add('materials', -4, -15, 1100, 'Alpine Pine Stand');
  add('materials', 47, 1, 1000, 'Ilam Timber');
  add('goodwill', 16, 12, 1200, 'Janakpur Paddy');
  add('goodwill', -29, 17, 1150, 'Lumbini Orchard');
  add('goodwill', -18, -14, 1050, 'Mustang Apple Terrace');
  add('goodwill', 2, 23, 1200, 'Terai Grain Belt');

  return nodes;
}

export function recalcSupply(state: MatchSnapshot): void {
  for (const f of state.factions) {
    let maxS = 4 + (hasPolicy(f, 'self_reliant_valley') ? 12 : 0);
    for (const b of state.buildings) {
      if (b.factionId === f.id && b.progress >= 1) {
        maxS += BUILDING_DEFS[b.type].supplyBonus;
      }
    }
    let used = 0;
    for (const u of state.units) {
      if (u.factionId === f.id) {
        used += UNIT_DEFS[u.type].supply;
      }
    }
    for (const b of state.buildings) {
      if (b.factionId === f.id) {
        for (const q of b.trainQueue) {
          used += UNIT_DEFS[q.unitType].supply;
        }
      }
    }
    f.supplyMax = Math.min(60, maxS);
    f.supplyUsed = used;
  }
}

export function createMatchState(opts: CreateMatchOptions): MatchSnapshot {
  const state: MatchSnapshot = {
    matchId: opts.matchId,
    mode: opts.mode,
    missionId: opts.mission?.id,
    missionTitle: opts.mission?.title,
    missionObjective: opts.mission?.objective,
    phase: 'active',
    tick: 0,
    elapsedSec: 0,
    dayTimePhase: 0.28,
    weather: 'clear',
    weatherRemainingSec: WEATHER_DURATION_SEC,
    weatherForecast: null,
    activeStormProvinceIds: [],
    victoryTarget: opts.victoryTarget,
    majorityHoldSec: 0,
    majorityHoldRequired: MAJORITY_HOLD_REQUIRED,
    majorityFactionId: null,
    winnerFactionId: null,
    nextEntityId: 1,
    nextFxId: 1,
    factions: [],
    provinces: PROVINCE_BLUEPRINTS.map((p, idx) => ({
      ...p,
      ownerFactionId: null,
      loyalty: 0,
      sentiment: 48 + ((idx * 13) % 24),
      turnout: 44 + ((idx * 17) % 30),
      moodLabel: 'Swinging',
      capturingFactionId: null,
      contested: false,
      stunUntil: 0,
      stormEffect: 'none',
      sheltered: false,
      garrisonSupplies: 75,
      supplyStatus: 'full',
    })),
    nodes: [],
    buildings: [],
    trenchLinks: [],
    units: [],
    convoys: [],
    activeReferendum: null,
    treaties: [],
    proposals: [],
    events: [],
    headlines: [],
  };

  state.nodes = createResourceNodes(state);

  opts.factions.forEach((fi, idx) => {
    const pal = FACTION_PALETTE[fi.colorIndex % FACTION_PALETTE.length];
    const arch = ARCHETYPES[fi.archetypeId];
    const startFlat = START_FLATS[idx % START_FLATS.length];
    const sx = fi.startX ?? startFlat.x;
    const sz = fi.startZ ?? startFlat.z;

    const botBonus = fi.isBot && fi.difficulty === 'master' ? 110 : fi.isBot && fi.difficulty === 'fierce' ? 50 : 0;
    const baseResources: ResourceBag = fi.startingResources
      ? { ...fi.startingResources }
      : { funds: 280 + botBonus, materials: 210 + botBonus, goodwill: 140 + Math.round(botBonus * 0.6) };

    const faction: FactionState = {
      id: fi.id,
      name: fi.name,
      partyTitle: arch.partyDefault,
      archetypeId: fi.archetypeId,
      colorHex: pal.hex,
      emblemShape: pal.emblem,
      flagDesign: fi.flagDesign,
      isHuman: fi.isHuman,
      isBot: fi.isBot,
      difficulty: fi.difficulty,
      connected: true,
      resources: baseResources,
      supplyUsed: 0,
      supplyMax: 16,
      upgrades: [],
      policies: [],
      policyInProgress: null,
      policyRemainingSec: 0,
      policyTotalSec: 0,
      constitutionalReform: null,
      reformInProgress: null,
      reformRemainingSec: 0,
      reformTotalSec: 0,
      referendumCooldownSec: 0,
      broadcastSurgeCooldown: 0,
      activeDilemma: null,
      activeScandal: null,
      activeDebate: null,
      speechCooldowns: { s1: 0, s2: 0 },
      rallyBoostCooldown: 0,
      trustMap: {},
      tradeCooldownMap: {},
      provincesHeld: 0,
      seats: 0,
      defeated: false,
      buffs: {
        buildSpeedUntil: 0,
        moveSpeedUntil: 0,
        defenseUntil: 0,
        convertSpeedUntil: 0,
      },
      stats: {
        speechesDelivered: 0,
        provincesCaptured: 0,
        votersPersuaded: 0,
        policiesEnacted: 0,
        scandalsContained: 0,
        debatesWon: 0,
      },
    };
    state.factions.push(faction);

    spawnBuilding(state, faction, 'hq', sx, sz, true);

    spawnUnit(state, faction, 'volunteer', sx + 4.2, sz - 2.0);
    spawnUnit(state, faction, 'volunteer', sx - 4.0, sz - 2.2);
    spawnUnit(state, faction, 'volunteer', sx + 2.8, sz + 4.0);
    spawnUnit(state, faction, 'orator', sx + (sx < 0 ? 5.5 : -5.5), sz + 1.5);
    spawnUnit(state, faction, 'banner', sx + (sx < 0 ? 6.5 : -6.5), sz - 1.5);
    spawnUnit(state, faction, 'hero', sx + (sx < 0 ? 4.8 : -4.8), sz + 0.0);

    // Master AI starts with an extra Orator & Banner for early pressure
    if (fi.isBot && fi.difficulty === 'master') {
      spawnUnit(state, faction, 'orator', sx + (sx < 0 ? 3.5 : -3.5), sz + 3.2);
      spawnUnit(state, faction, 'musician', sx + (sx < 0 ? 2.5 : -2.5), sz - 3.5);
    }

    if (fi.initialProvince) {
      const prov = state.provinces.find((p) => p.id === fi.initialProvince);
      if (prov) {
        prov.ownerFactionId = faction.id;
        prov.capturingFactionId = faction.id;
        prov.loyalty = 100;
        prov.sentiment = 76;
        prov.moodLabel = 'Loyal';
      }
    }
  });

  recalcSupply(state);
  recalcProvinceTotals(state);
  pushHeadline(
    state,
    opts.mission
      ? `${opts.mission.title}: ${opts.mission.objective}`
      : `Campaign season opens! Hold ${opts.victoryTarget} of 7 Provinces to win the mandate.`,
    '#d99527',
    'BREAKING'
  );
  return state;
}

function getFaction(state: MatchSnapshot, id: string): FactionState | undefined {
  return state.factions.find((f) => f.id === id);
}

function factionHasBonus(state: MatchSnapshot, factionId: string, bonus: string): boolean {
  return state.provinces.some((p) => p.ownerFactionId === factionId && p.bonusType === bonus);
}

function recalcProvinceTotals(state: MatchSnapshot): void {
  for (const f of state.factions) {
    let held = 0;
    let seats = 0;
    const seatBonus = hasPolicy(f, 'self_reliant_valley') ? 20 : 0;
    const seatMult = hasReform(f, 'proportional_rep') ? 1.35 : 1.0;
    for (const p of state.provinces) {
      if (p.ownerFactionId === f.id) {
        held++;
        seats += Math.round((p.seatsValue + seatBonus) * seatMult);
      }
    }
    f.provincesHeld = held;
    f.seats = seats;
  }
}

export function applyCommand(state: MatchSnapshot, cmd: CommandPayload): { ok: boolean; error?: string } {
  if (state.phase !== 'active') return { ok: false, error: 'Match not active' };
  const faction = getFaction(state, cmd.factionId);
  if (!faction || faction.defeated) return { ok: false, error: 'Invalid faction' };

  switch (cmd.kind) {
    case 'order': {
      if (!Number.isFinite(cmd.x) || !Number.isFinite(cmd.z)) return { ok: false, error: 'Invalid coordinates' };
      if (!Array.isArray(cmd.unitIds) || cmd.unitIds.length === 0) return { ok: false, error: 'No units selected' };
      if (cmd.action === 'escort') {
        if (!cmd.targetId) return { ok: false, error: 'No convoy specified' };
        const cv = state.convoys.find((c) => c.id === cmd.targetId && c.factionId === faction.id);
        if (!cv) return { ok: false, error: 'Convoy unavailable' };
        const count = Math.min(cmd.unitIds.length, 40);
        for (let i = 0; i < count; i++) {
          const uid = cmd.unitIds[i];
          if (typeof uid !== 'string') continue;
          const u = state.units.find((un) => un.id === uid && un.factionId === faction.id);
          if (!u || u.state === 'retreating') continue;
          u.escortConvoyId = cv.id;
          u.targetId = cv.id;
          u.targetX = cv.x;
          u.targetZ = cv.z;
          u.state = 'moving';
          u.lastActionTick = state.tick;
        }
        return { ok: true };
      }
      if (cmd.action === 'debate' && cmd.targetId) {
        const targetUnit = state.units.find((un) => un.id === cmd.targetId);
        const targetBldg = state.buildings.find((bl) => bl.id === cmd.targetId);
        const targetFactionId = targetUnit?.factionId ?? targetBldg?.factionId;
        if (targetFactionId && targetFactionId !== faction.id && areTreatyAllied(state, faction.id, targetFactionId)) {
          return { ok: false, error: 'Cannot debate an ally under an active treaty' };
        }
      }
      const target = clampToPlayable(cmd.x, cmd.z);
      const count = Math.min(cmd.unitIds.length, 40);
      for (let i = 0; i < count; i++) {
        const uid = cmd.unitIds[i];
        if (typeof uid !== 'string') continue;
        const u = state.units.find((un) => un.id === uid && un.factionId === faction.id);
        if (!u || u.state === 'retreating') continue;

        const cols = Math.ceil(Math.sqrt(count));
        const ox = ((i % cols) - (cols - 1) / 2) * 1.55;
        const oz = (Math.floor(i / cols) - Math.floor((count - 1) / cols) / 2) * 1.55;
        const tx = clampToPlayable(target.x + ox, target.z + oz);

        u.escortConvoyId = null;
        u.targetId = cmd.targetId ?? null;
        u.targetX = tx.x;
        u.targetZ = tx.z;
        u.lastActionTick = state.tick;

        if (cmd.action === 'gather' && u.type === 'volunteer' && cmd.targetId) {
          u.state = 'gathering';
        } else if (cmd.action === 'build' && u.type === 'volunteer' && cmd.targetId) {
          u.state = 'building';
        } else if (cmd.action === 'debate' && cmd.targetId) {
          u.state = 'debating';
        } else {
          u.state = 'moving';
        }
      }
      return { ok: true };
    }

    case 'fortify': {
      const b = state.buildings.find((bl) => bl.id === cmd.buildingId && bl.factionId === faction.id);
      if (!b || b.progress < 1) return { ok: false, error: 'Structure unavailable' };
      if (b.type !== 'sandbag_ring' && b.type !== 'watch_post') {
        return { ok: false, error: 'Only Foxholes & Watchposts can be fortified' };
      }
      if (b.tier >= 3) return { ok: false, error: 'Already at maximum Tier 3 bunker' };
      if (b.tierUpgradeInProgress) return { ok: false, error: 'Fortification already underway' };
      const nextTier = (b.tier + 1) as 2 | 3;
      const cost = BUNKER_TIER_COSTS[nextTier];
      if (!canAfford(faction.resources, cost)) {
        return {
          ok: false,
          error: `Need ${cost.funds}F · ${cost.materials}M · ${cost.goodwill}GW to fortify Tier ${nextTier}`,
        };
      }
      spend(faction.resources, cost);
      const speedMult = hasPolicy(faction, 'digital_governance') ? 0.78 : 1.0;
      const dur = Math.max(3, BUNKER_TIER_BUILD_SEC[nextTier] * speedMult);
      b.tierUpgradeInProgress = true;
      b.tierUpgradeRemainingSec = dur;
      b.tierUpgradeTotalSec = dur;
      return { ok: true };
    }

    case 'build': {
      if (!Number.isFinite(cmd.x) || !Number.isFinite(cmd.z)) return { ok: false, error: 'Invalid placement' };
      const def = BUILDING_DEFS[cmd.buildingType];
      if (!def || cmd.buildingType === 'hq') return { ok: false, error: 'Cannot build this type' };
      if (def.requiresPolicy && !hasPolicy(faction, def.requiresPolicy)) {
        return { ok: false, error: `Requires ${POLICY_DEFS[def.requiresPolicy].label} in Policy Tree` };
      }
      const cost = getBuildingCostForFaction(faction, cmd.buildingType);
      if (!canAfford(faction.resources, cost)) return { ok: false, error: 'Insufficient resources' };

      const pos = clampToPlayable(cmd.x, cmd.z);
      for (const b of state.buildings) {
        if (dist(pos.x, pos.z, b.x, b.z) < BUILDING_DEFS[b.type].radius + def.radius * 0.65) {
          return { ok: false, error: 'Too close to another building' };
        }
      }
      for (const p of state.provinces) {
        if (dist(pos.x, pos.z, p.x, p.z) < 5.0 + def.radius) {
          return { ok: false, error: 'Too close to Province Town Square' };
        }
      }

      spend(faction.resources, cost);
      const b = spawnBuilding(state, faction, cmd.buildingType, pos.x, pos.z, false);

      let assigned = 0;
      const safeBuilders = Array.isArray(cmd.builderIds) ? cmd.builderIds.slice(0, 8) : [];
      for (const uid of safeBuilders) {
        if (typeof uid !== 'string') continue;
        const u = state.units.find(
          (un) => un.id === uid && un.factionId === faction.id && un.type === 'volunteer' && un.state !== 'retreating'
        );
        if (u) {
          u.escortConvoyId = null;
          u.state = 'building';
          u.targetId = b.id;
          u.targetX = b.x;
          u.targetZ = b.z;
          assigned++;
        }
      }
      if (assigned === 0) {
        const nearest = state.units
          .filter((u) => u.factionId === faction.id && u.type === 'volunteer' && u.state !== 'retreating')
          .sort((a, c) => dist(a.x, a.z, b.x, b.z) - dist(c.x, c.z, b.x, b.z))[0];
        if (nearest) {
          nearest.state = 'building';
          nearest.targetId = b.id;
          nearest.targetX = b.x;
          nearest.targetZ = b.z;
        }
      }
      return { ok: true };
    }

    case 'train': {
      const b = state.buildings.find((bl) => bl.id === cmd.buildingId && bl.factionId === faction.id && bl.progress >= 1);
      if (!b) return { ok: false, error: 'Building unavailable' };
      const bdef = BUILDING_DEFS[b.type];
      if (!bdef.trains.includes(cmd.unitType)) return { ok: false, error: 'Unit not trained here' };
      if (b.trainQueue.length >= 5) return { ok: false, error: 'Queue full' };
      const udef = UNIT_DEFS[cmd.unitType];
      if (cmd.unitType === 'hero') {
        const hasHero =
          state.units.some((u) => u.factionId === faction.id && u.type === 'hero') ||
          state.buildings.some(
            (bl) => bl.factionId === faction.id && bl.trainQueue.some((q) => q.unitType === 'hero')
          );
        if (hasHero) return { ok: false, error: 'Only one Party Leader at a time' };
      }
      if (faction.supplyUsed + udef.supply > faction.supplyMax) return { ok: false, error: 'Build a Tea Stall for more supply' };
      if (!canAfford(faction.resources, udef.cost)) return { ok: false, error: 'Insufficient resources' };

      spend(faction.resources, udef.cost);
      const speedMult =
        (hasPolicy(faction, 'digital_governance') ? 0.75 : 1.0) *
        (hasReform(faction, 'federal_restructuring') ? 1.15 : 1.0);
      const tSec = Math.max(2, udef.trainSec * speedMult);
      b.trainQueue.push({
        unitType: cmd.unitType,
        remainingSec: tSec,
        totalSec: tSec,
      });
      recalcSupply(state);
      return { ok: true };
    }

    case 'upgrade': {
      const b = state.buildings.find((bl) => bl.id === cmd.buildingId && bl.factionId === faction.id && bl.progress >= 1);
      if (!b) return { ok: false, error: 'Building unavailable' };
      if (!BUILDING_DEFS[b.type].upgrades.includes(cmd.upgradeId)) return { ok: false, error: 'Invalid upgrade' };
      if (faction.upgrades.includes(cmd.upgradeId) || b.upgradeInProgress) return { ok: false, error: 'Already researched' };
      const upDef = UPGRADE_DEFS[cmd.upgradeId];
      if (!canAfford(faction.resources, upDef.cost)) return { ok: false, error: 'Insufficient resources' };

      spend(faction.resources, upDef.cost);
      b.upgradeInProgress = cmd.upgradeId;
      b.upgradeRemainingSec = upDef.researchSec;
      b.upgradeTotalSec = upDef.researchSec;
      return { ok: true };
    }

    case 'policy': {
      const pDef = POLICY_DEFS[cmd.policyId];
      if (!pDef) return { ok: false, error: 'Unknown policy' };
      if (faction.policies.includes(cmd.policyId)) return { ok: false, error: 'Policy already enacted' };
      if (faction.policyInProgress) return { ok: false, error: 'Another reform is underway' };
      if (pDef.requires && !faction.policies.includes(pDef.requires)) {
        return { ok: false, error: `Requires ${POLICY_DEFS[pDef.requires].label}` };
      }
      if (!canAfford(faction.resources, pDef.cost)) return { ok: false, error: 'Insufficient resources' };

      spend(faction.resources, pDef.cost);
      const speedMult = hasPolicy(faction, 'digital_governance') ? 0.75 : 1.0;
      const rSec = Math.max(4, pDef.researchSec * speedMult);
      faction.policyInProgress = cmd.policyId;
      faction.policyRemainingSec = rSec;
      faction.policyTotalSec = rSec;
      return { ok: true };
    }

    case 'constitutional_reform': {
      const rDef = CONSTITUTIONAL_REFORM_DEFS[cmd.reformId];
      if (!rDef) return { ok: false, error: 'Unknown constitutional charter' };
      if (faction.constitutionalReform) {
        return { ok: false, error: 'Constitutional charter already enacted' };
      }
      if (faction.reformInProgress) {
        return { ok: false, error: 'Another charter referendum is underway' };
      }
      if (state.activeReferendum) {
        return { ok: false, error: 'A national referendum is already open for voting' };
      }
      if (faction.referendumCooldownSec > 0) {
        return {
          ok: false,
          error: `Referendum cooling down (${Math.ceil(faction.referendumCooldownSec)}s)`,
        };
      }
      if (!canAfford(faction.resources, rDef.cost)) {
        return { ok: false, error: 'Insufficient resources to call referendum' };
      }
      spend(faction.resources, rDef.cost);
      const rSec = Math.max(20, Math.round(REFERENDUM_DURATION_SEC * (hasPolicy(faction, 'digital_governance') ? 0.85 : 1.0)));
      const votes: Record<string, 'yes' | 'no' | 'undecided'> = {};
      for (const p of state.provinces) {
        if (p.ownerFactionId === faction.id) {
          votes[p.id] = 'yes';
        } else if (p.ownerFactionId && areTreatyAllied(state, faction.id, p.ownerFactionId)) {
          votes[p.id] = 'undecided';
        } else if (p.ownerFactionId) {
          votes[p.id] = 'no';
        } else {
          votes[p.id] = 'undecided';
        }
      }
      const threshold = Math.min(state.provinces.length, Math.max(3, Math.ceil(state.provinces.length * 0.55)));
      state.activeReferendum = {
        id: `ref_${state.nextFxId++}`,
        sponsorFactionId: faction.id,
        reformId: cmd.reformId,
        remainingSec: rSec,
        totalSec: rSec,
        threshold,
        votes,
        lobbiedBy: {},
      };
      faction.reformInProgress = cmd.reformId;
      faction.reformRemainingSec = rSec;
      faction.reformTotalSec = rSec;
      const hq = state.buildings.find((b) => b.factionId === faction.id && b.type === 'hq');
      pushFx(state, 'referendum_vote', hq?.x ?? 0, hq?.z ?? 0, rDef.accentHex, faction.id, {
        radius: 18,
        text: 'Referendum Called!',
      });
      pushHeadline(
        state,
        `REFERENDUM: ${faction.name} puts ${rDef.label} to a national vote (${threshold}/${state.provinces.length} provinces needed)! Lobby neutral provinces.`,
        rDef.accentHex,
        'REFORM'
      );
      return { ok: true };
    }

    case 'referendum_lobby': {
      const ref = state.activeReferendum;
      if (!ref) return { ok: false, error: 'No active referendum to lobby' };
      const prov = state.provinces.find((p) => p.id === cmd.provinceId);
      if (!prov) return { ok: false, error: 'Province not found' };
      if (prov.ownerFactionId === ref.sponsorFactionId && cmd.stance === 'no') {
        return { ok: false, error: 'Cannot oppose the sponsor inside their own stronghold' };
      }
      if (ref.votes[prov.id] === cmd.stance) {
        return { ok: false, error: `${prov.name} already leans ${cmd.stance.toUpperCase()}` };
      }
      if (!canAfford(faction.resources, REFERENDUM_LOBBY_COST)) {
        return {
          ok: false,
          error: `Need ${REFERENDUM_LOBBY_COST.funds}F · ${REFERENDUM_LOBBY_COST.goodwill}GW to lobby`,
        };
      }
      spend(faction.resources, REFERENDUM_LOBBY_COST);
      ref.votes[prov.id] = cmd.stance;
      ref.lobbiedBy[prov.id] = faction.id;
      prov.sentiment = Math.min(100, prov.sentiment + 8);
      prov.turnout = Math.min(100, prov.turnout + 10);
      faction.stats.votersPersuaded += 6;
      pushFx(
        state,
        'referendum_vote',
        prov.x,
        prov.z,
        cmd.stance === 'yes' ? '#7ce0a8' : '#e86a42',
        faction.id,
        {
          radius: 12,
          text: cmd.stance === 'yes' ? 'Endorsed YES' : 'Swung NO',
        }
      );
      pushHeadline(
        state,
        `${faction.name} lobbies ${prov.name} to vote ${cmd.stance.toUpperCase()} on ${CONSTITUTIONAL_REFORM_DEFS[ref.reformId].label}!`,
        faction.colorHex,
        'REFORM'
      );
      return { ok: true };
    }

    case 'convoy_repair': {
      const cv = state.convoys.find((c) => c.id === cmd.convoyId && c.factionId === faction.id);
      if (!cv) return { ok: false, error: 'Supply convoy not found' };
      if (!cv.brokenDown) return { ok: false, error: 'Convoy does not need repair' };
      if (!canAfford(faction.resources, CONVOY_REPAIR_COST)) {
        return {
          ok: false,
          error: `Need ${CONVOY_REPAIR_COST.funds}F · ${CONVOY_REPAIR_COST.materials}M for field repair`,
        };
      }
      spend(faction.resources, CONVOY_REPAIR_COST);
      cv.brokenDown = false;
      cv.breakdownRemainingSec = 0;
      cv.breakdownCheckAccum = 0;
      cv.stalled = cv.inBlizzard && !cv.sheltered;
      pushFx(state, 'convoy_repaired', cv.x, cv.z, '#7ce0a8', faction.id, {
        radius: 6,
        text: 'Repaired',
      });
      pushHeadline(
        state,
        `${faction.name} dispatches a field tow crew to repair a stranded supply truck.`,
        '#7ce0a8',
        'BREAKING'
      );
      return { ok: true };
    }

    case 'broadcast_surge': {
      const studios = state.buildings.filter(
        (b) => b.factionId === faction.id && b.type === 'tv_studio' && b.progress >= 1
      );
      if (studios.length === 0) {
        return { ok: false, error: 'Build a Radio & TV Studio first' };
      }
      if (faction.broadcastSurgeCooldown > 0) {
        return { ok: false, error: `Broadcast cooling down (${Math.ceil(faction.broadcastSurgeCooldown)}s)` };
      }
      const influenceCost = getBroadcastSurgeCost(faction);
      if (faction.resources.goodwill < influenceCost) {
        return { ok: false, error: `Need ${influenceCost} Influence (GW) to broadcast` };
      }
      const controlled = state.provinces.filter((p) => p.ownerFactionId === faction.id);
      if (controlled.length === 0) {
        return { ok: false, error: 'Control at least 1 province to broadcast nationwide' };
      }
      faction.resources.goodwill -= influenceCost;
      faction.broadcastSurgeCooldown = BROADCAST_SURGE_COOLDOWN_SEC;
      const turnoutMult = hasReform(faction, 'proportional_rep') ? 1.3 : 1.0;
      const turnoutGain = Math.round(24 * turnoutMult);
      for (const p of controlled) {
        p.turnout = Math.min(100, p.turnout + turnoutGain);
        p.sentiment = Math.min(100, p.sentiment + 10);
        p.loyalty = Math.min(100, p.loyalty + 8);
        pushFx(state, 'broadcast_wave', p.x, p.z, faction.colorHex, faction.id, {
          radius: 14,
          text: `+${turnoutGain}% Turnout`,
        });
      }
      for (const st of studios) {
        pushFx(state, 'broadcast_wave', st.x, st.z, '#6cb8ff', faction.id, {
          radius: 28,
          text: 'ON AIR',
        });
      }
      faction.stats.votersPersuaded += controlled.length * 8;
      pushHeadline(
        state,
        `ON AIR: ${faction.name} runs a nationwide TV & Radio Broadcast (+${turnoutGain}% Turnout across ${controlled.length} provinces)!`,
        faction.colorHex,
        'BROADCAST'
      );
      return { ok: true };
    }

    case 'rally_boost': {
      if (faction.rallyBoostCooldown > 0) return { ok: false, error: 'Rally surge cooling down' };
      if (faction.resources.goodwill < RALLY_BOOST_COST_GOODWILL) return { ok: false, error: 'Need more Goodwill' };
      const prov = state.provinces.find((p) => p.id === cmd.provinceId);
      if (!prov) return { ok: false, error: 'Province not found' };

      faction.resources.goodwill -= RALLY_BOOST_COST_GOODWILL;
      faction.rallyBoostCooldown = RALLY_BOOST_COOLDOWN_SEC;
      const turnoutBoost = Math.round(18 * (hasReform(faction, 'proportional_rep') ? 1.3 : 1.0));
      prov.sentiment = Math.min(100, prov.sentiment + 24);
      prov.turnout = Math.min(100, prov.turnout + turnoutBoost);
      if (prov.ownerFactionId === faction.id) {
        prov.loyalty = Math.min(100, prov.loyalty + 20);
      } else if (prov.capturingFactionId === faction.id) {
        prov.loyalty = Math.min(100, prov.loyalty + 16);
      } else {
        prov.loyalty = Math.max(0, prov.loyalty - 18);
      }
      pushFx(state, 'speech', prov.x, prov.z, faction.colorHex, faction.id, {
        radius: 13,
        text: `Surge: ${prov.name}`,
      });
      pushHeadline(
        state,
        `${faction.name} launches a surprise Rally Surge in ${prov.name}!`,
        faction.colorHex,
        'PROVINCE'
      );
      return { ok: true };
    }

    case 'dilemma': {
      const dil = faction.activeDilemma;
      if (!dil || dil.id !== cmd.dilemmaId) return { ok: false, error: 'Dilemma expired' };
      faction.activeDilemma = null;

      if (dil.eventKey === 'landslide_road') {
        if (cmd.choice === 'a') {
          faction.resources.funds = Math.max(0, faction.resources.funds - 85);
          state.provinces.forEach((p) => {
            if (p.ownerFactionId === faction.id || p.capturingFactionId === faction.id) {
              p.sentiment = Math.min(100, p.sentiment + 18);
            }
          });
          pushHeadline(state, `${faction.name} clears the highway fast — voter trust jumps!`, faction.colorHex);
        } else {
          faction.resources.goodwill += 60;
          faction.resources.materials += 50;
          pushHeadline(state, `${faction.name} volunteers shovel mud together for goodwill!`, faction.colorHex);
        }
      } else if (dil.eventKey === 'festival_stage') {
        if (cmd.choice === 'a') {
          faction.resources.funds = Math.max(0, faction.resources.funds - 65);
          faction.resources.goodwill += 50;
          state.provinces.forEach((p) => {
            p.turnout = Math.min(100, p.turnout + 12);
          });
          pushHeadline(state, `${faction.name} sponsors a roaring Madal circle at the festival!`, faction.colorHex);
        } else {
          state.provinces.forEach((p) => {
            if (p.ownerFactionId === faction.id) p.sentiment = Math.min(100, p.sentiment + 14);
          });
          pushHeadline(state, `${faction.name} earns quiet respect on a listening walk.`, faction.colorHex);
        }
      } else if (dil.eventKey === 'viral_rumor') {
        if (cmd.choice === 'a') {
          faction.resources.goodwill += 75;
          for (const u of state.units) {
            if (u.factionId === faction.id) u.morale = Math.min(u.maxMorale, u.morale + 15);
          }
          pushHeadline(state, `${faction.name} embraces the viral meme — morale rebounds!`, faction.colorHex);
        } else {
          faction.resources.goodwill = Math.max(0, faction.resources.goodwill - 50);
          faction.resources.funds += 120;
          pushHeadline(state, `${faction.name} publishes a detailed fact-sheet — donors rally!`, faction.colorHex);
        }
      } else {
        if (cmd.choice === 'a') {
          faction.resources.materials += 110;
          state.provinces.forEach((p) => {
            if (p.ownerFactionId === faction.id) p.sentiment = Math.min(100, p.sentiment + 10);
          });
          pushHeadline(state, `${faction.name} backs the harvest co-op across the plains.`, faction.colorHex);
        } else {
          faction.resources.funds += 135;
          state.provinces.forEach((p) => {
            p.turnout = Math.min(100, p.turnout + 10);
          });
          pushHeadline(state, `${faction.name} packs the bazaar for a high-energy debate!`, faction.colorHex);
        }
      }
      return { ok: true };
    }

    case 'scandal': {
      const sc = faction.activeScandal;
      if (!sc || sc.id !== cmd.scandalId) return { ok: false, error: 'Scandal already resolved' };

      if (cmd.choice === 'funds') {
        if (faction.resources.funds < sc.costFunds) return { ok: false, error: `Need ${sc.costFunds} Funds for emergency PR` };
        faction.resources.funds -= sc.costFunds;
        faction.activeScandal = null;
        faction.stats.scandalsContained++;
        for (const p of state.provinces) {
          if (p.ownerFactionId === faction.id) {
            p.sentiment = Math.min(100, p.sentiment + 6);
          }
        }
        pushHeadline(
          state,
          `${faction.name} swiftly contains "${sc.title}" with emergency audit & PR response.`,
          faction.colorHex,
          'SCANDAL'
        );
      } else if (cmd.choice === 'apology') {
        if (faction.resources.goodwill < sc.costGoodwill) return { ok: false, error: `Need ${sc.costGoodwill} Goodwill to apologize` };
        faction.resources.goodwill -= sc.costGoodwill;
        faction.activeScandal = null;
        faction.stats.scandalsContained++;
        applyScandalFallout(state, faction, 6, 4);
        for (const u of state.units) {
          if (u.factionId === faction.id) u.morale = Math.min(u.maxMorale, u.morale + 15);
        }
        pushHeadline(
          state,
          `${faction.name} holds a candid town-hall apology over "${sc.title}".`,
          faction.colorHex,
          'SCANDAL'
        );
      } else {
        faction.activeScandal = null;
        applyScandalFallout(state, faction, sc.severity === 'major' ? 22 : 16, sc.severity === 'major' ? 16 : 11);
        pushHeadline(
          state,
          `${faction.name} deflects "${sc.title}" — voter loyalty takes a sharp hit!`,
          '#e84c3d',
          'SCANDAL'
        );
      }
      return { ok: true };
    }

    case 'debate_answer': {
      const deb = faction.activeDebate;
      if (!deb || deb.id !== cmd.debateId) return { ok: false, error: 'Town-hall debate ended' };
      const style: DebateChoiceStyle =
        cmd.choiceStyle === 'facts' || cmd.choiceStyle === 'wit' || cmd.choiceStyle === 'promise'
          ? cmd.choiceStyle
          : 'facts';
      const seed = (state.tick * 13 + deb.round * 29 + deb.provinceName.length * 7) % 100;
      let playerGain = 20;
      if (style === 'facts') {
        playerGain = 21 + (seed % 7) + (faction.archetypeId === 'builder' || faction.archetypeId === 'reformer' ? 6 : 0);
      } else if (style === 'wit') {
        playerGain = 15 + (seed % 20) + (faction.archetypeId === 'disruptor' ? 7 : 0);
      } else {
        playerGain = 19 + (seed % 11) + (faction.archetypeId === 'organizer' ? 6 : 0);
      }
      const rivalGain = 15 + ((seed * 3 + 11) % 13);
      deb.playerEnthusiasm += playerGain;
      deb.rivalEnthusiasm += rivalGain;

      const styleLabel = style === 'facts' ? 'Policy Facts' : style === 'wit' ? 'Sharp Wit' : 'Bold Pledge';
      if (deb.round < deb.totalRounds) {
        const nextPromptIdx = (deb.round + state.tick) % TOWN_HALL_PROMPTS.length;
        const nextPrompt = TOWN_HALL_PROMPTS[nextPromptIdx];
        deb.round += 1;
        deb.question = nextPrompt.question;
        deb.options = nextPrompt.options;
        deb.expiresAtSec = state.elapsedSec + 24;
        deb.lastFeedback =
          playerGain >= rivalGain
            ? `Crowd loved your ${styleLabel}! (+${playerGain} vs +${rivalGain})`
            : `Tough round — ${deb.rivalName} surged! (+${playerGain} vs +${rivalGain})`;
      } else {
        const won = deb.playerEnthusiasm >= deb.rivalEnthusiasm;
        const prov = state.provinces.find((p) => p.id === deb.provinceId);
        faction.activeDebate = null;
        if (won) {
          faction.stats.debatesWon += 1;
          faction.resources.goodwill += 45;
          if (prov) {
            prov.sentiment = Math.min(100, prov.sentiment + 22);
            prov.turnout = Math.min(100, prov.turnout + 18);
            if (prov.ownerFactionId === faction.id || prov.capturingFactionId === faction.id) {
              prov.loyalty = Math.min(100, prov.loyalty + 20);
            } else {
              prov.loyalty = Math.max(0, prov.loyalty - 20);
            }
            pushFx(state, 'capture', prov.x, prov.z, faction.colorHex, faction.id, {
              radius: 14,
              text: 'Debate Won!',
            });
          }
          pushHeadline(
            state,
            `${faction.name} wins the televised ${deb.provinceName} Town-Hall Debate against ${deb.rivalName}! (+45 GW)`,
            faction.colorHex,
            'DEBATE'
          );
        } else {
          if (prov) {
            prov.sentiment = Math.max(15, prov.sentiment - 8);
          }
          pushHeadline(
            state,
            `${deb.rivalName} edges out ${faction.name} in the ${deb.provinceName} Town-Hall Debate!`,
            deb.rivalColorHex,
            'DEBATE'
          );
        }
      }
      return { ok: true };
    }

    case 'diplomacy_propose': {
      if (cmd.targetFactionId === faction.id) return { ok: false, error: 'Cannot sign a treaty with yourself' };
      const target = getFaction(state, cmd.targetFactionId);
      if (!target || target.defeated) return { ok: false, error: 'Rival faction unavailable' };
      if (cmd.treatyType !== 'nap' && cmd.treatyType !== 'coalition') {
        return { ok: false, error: 'Unknown treaty type' };
      }

      const existing = getActiveTreaty(state, faction.id, target.id);
      if (existing?.type === 'coalition') {
        return { ok: false, error: `Already in a coalition with ${target.name}` };
      }
      if (existing?.type === 'nap' && cmd.treatyType === 'nap') {
        return { ok: false, error: `Already have a Non-Aggression Pact with ${target.name}` };
      }
      const dup = state.proposals.find(
        (pr) =>
          pr.fromFactionId === faction.id &&
          pr.toFactionId === target.id &&
          pr.type === cmd.treatyType
      );
      if (dup) return { ok: false, error: 'Proposal already pending' };

      state.proposals.push({
        id: `prop_${state.nextFxId++}`,
        fromFactionId: faction.id,
        toFactionId: target.id,
        type: cmd.treatyType,
        expiresAtSec: state.elapsedSec + 28,
      });
      pushHeadline(
        state,
        `${faction.name} proposes a ${cmd.treatyType === 'coalition' ? 'Joint-Ticket Coalition' : 'Non-Aggression Pact'} to ${target.name}!`,
        faction.colorHex,
        'TREATY'
      );
      return { ok: true };
    }

    case 'diplomacy_respond': {
      const idx = state.proposals.findIndex((pr) => pr.id === cmd.proposalId && pr.toFactionId === faction.id);
      if (idx < 0) return { ok: false, error: 'Proposal expired or invalid' };
      const prop = state.proposals[idx];
      state.proposals.splice(idx, 1);
      const sender = getFaction(state, prop.fromFactionId);
      if (!sender || sender.defeated) return { ok: false, error: 'Sender no longer active' };

      if (!cmd.accept) {
        adjustTrust(state, faction.id, sender.id, -8);
        pushHeadline(
          state,
          `${faction.name} politely declines ${sender.name}'s ${prop.type === 'coalition' ? 'coalition ticket' : 'peace pact'}.`,
          faction.colorHex,
          'TREATY'
        );
        return { ok: true };
      }

      // Upgrade any existing NAP before recording new treaty
      state.treaties = state.treaties.filter(
        (t) => !((t.factionA === faction.id && t.factionB === sender.id) || (t.factionA === sender.id && t.factionB === faction.id))
      );
      state.treaties.push({
        id: `tr_${state.nextFxId++}`,
        type: prop.type,
        factionA: sender.id,
        factionB: faction.id,
        startedAtSec: state.elapsedSec,
        expiresAtSec: prop.type === 'nap' ? state.elapsedSec + NAP_DURATION_SEC : null,
      });
      adjustTrust(state, faction.id, sender.id, prop.type === 'coalition' ? 40 : 22);
      pushHeadline(
        state,
        prop.type === 'coalition'
          ? `COALITION FORMED! ${sender.name} & ${faction.name} unite on a Joint Ticket!`
          : `PACT SIGNED! ${sender.name} & ${faction.name} agree to a ${NAP_DURATION_SEC}s Non-Aggression Pact.`,
        faction.colorHex,
        'TREATY'
      );
      return { ok: true };
    }

    case 'diplomacy_break': {
      const idx = state.treaties.findIndex(
        (t) => t.id === cmd.treatyId && (t.factionA === faction.id || t.factionB === faction.id)
      );
      if (idx < 0) return { ok: false, error: 'Treaty not found' };
      const tr = state.treaties[idx];
      state.treaties.splice(idx, 1);
      const otherId = tr.factionA === faction.id ? tr.factionB : tr.factionA;
      const other = getFaction(state, otherId);
      faction.resources.goodwill = Math.max(0, faction.resources.goodwill - BREAK_TREATY_PENALTY_GW);
      adjustTrust(state, faction.id, otherId, -45);
      pushHeadline(
        state,
        `${faction.name} tears up their ${tr.type === 'coalition' ? 'Joint Coalition' : 'Non-Aggression Pact'} with ${other?.name ?? 'a rival'}! (-${BREAK_TREATY_PENALTY_GW} GW)`,
        '#e84c3d',
        'BREAKING'
      );
      return { ok: true };
    }

    case 'diplomacy_trade': {
      if (cmd.targetFactionId === faction.id) return { ok: false, error: 'Cannot trade with yourself' };
      const target = getFaction(state, cmd.targetFactionId);
      if (!target || target.defeated) return { ok: false, error: 'Rival faction unavailable' };
      if ((faction.tradeCooldownMap[target.id] ?? 0) > 0) {
        return { ok: false, error: `Trade cooling down (${Math.ceil(faction.tradeCooldownMap[target.id])}s)` };
      }

      if (cmd.direction === 'funds_to_goodwill') {
        if (faction.resources.funds < TRADE_FUNDS_AMOUNT) return { ok: false, error: `Need ${TRADE_FUNDS_AMOUNT} Funds to trade` };
        if (target.resources.goodwill < TRADE_GOODWILL_AMOUNT) return { ok: false, error: `${target.name} lacks enough Goodwill` };
        faction.resources.funds -= TRADE_FUNDS_AMOUNT;
        faction.resources.goodwill += TRADE_GOODWILL_AMOUNT;
        target.resources.funds += TRADE_FUNDS_AMOUNT;
        target.resources.goodwill -= TRADE_GOODWILL_AMOUNT;
      } else {
        if (faction.resources.goodwill < TRADE_GOODWILL_AMOUNT) return { ok: false, error: `Need ${TRADE_GOODWILL_AMOUNT} Goodwill to trade` };
        if (target.resources.funds < TRADE_FUNDS_AMOUNT) return { ok: false, error: `${target.name} lacks enough Funds` };
        faction.resources.goodwill -= TRADE_GOODWILL_AMOUNT;
        faction.resources.funds += TRADE_FUNDS_AMOUNT;
        target.resources.goodwill += TRADE_GOODWILL_AMOUNT;
        target.resources.funds -= TRADE_FUNDS_AMOUNT;
      }

      faction.tradeCooldownMap[target.id] = TRADE_COOLDOWN_SEC;
      adjustTrust(state, faction.id, target.id, 14);
      pushHeadline(
        state,
        `${faction.name} & ${target.name} complete a back-channel influence exchange.`,
        faction.colorHex,
        'TREATY'
      );
      return { ok: true };
    }

    case 'rally': {
      const b = state.buildings.find((bl) => bl.id === cmd.buildingId && bl.factionId === faction.id);
      if (!b || !Number.isFinite(cmd.x) || !Number.isFinite(cmd.z)) return { ok: false, error: 'Invalid rally' };
      const pos = clampToPlayable(cmd.x, cmd.z);
      b.rallyX = pos.x;
      b.rallyZ = pos.z;
      return { ok: true };
    }

    case 'speech': {
      const arch = ARCHETYPES[faction.archetypeId];
      const sp = cmd.slot === 's1' ? arch.speech1 : arch.speech2;
      if (faction.speechCooldowns[cmd.slot] > 0) return { ok: false, error: 'Speech cooling down' };
      if (faction.resources.goodwill < sp.costGoodwill) return { ok: false, error: 'Need more Goodwill' };

      const hero = state.units.find((u) => u.factionId === faction.id && u.type === 'hero');
      const hq = state.buildings.find((b) => b.factionId === faction.id && b.type === 'hq');
      const originX = Number.isFinite(cmd.x) ? clampToPlayable(cmd.x!, cmd.z ?? 0).x : hero?.x ?? hq?.x ?? 0;
      const originZ = Number.isFinite(cmd.z) ? clampToPlayable(cmd.x ?? 0, cmd.z!).z : hero?.z ?? hq?.z ?? 0;

      const cdMult =
        (hasPolicy(faction, 'civic_livestream') ? 0.7 : 1.0) *
        (hasReform(faction, 'executive_mandate') ? 0.8 : 1.0);
      faction.resources.goodwill -= sp.costGoodwill;
      faction.speechCooldowns[cmd.slot] = Math.round(sp.cooldownSec * cdMult);
      faction.stats.speechesDelivered++;

      // Boost nearby province sentiment & turnout when speaking
      const prTurnoutMult = hasReform(faction, 'proportional_rep') ? 1.3 : 1.0;
      for (const p of state.provinces) {
        if (dist(p.x, p.z, originX, originZ) < 19) {
          p.sentiment = Math.min(100, p.sentiment + 14);
          p.turnout = Math.min(100, p.turnout + Math.round(16 * prTurnoutMult));
        }
      }

      if (faction.archetypeId === 'builder' && cmd.slot === 's1') {
        faction.buffs.buildSpeedUntil = state.elapsedSec + 10;
        for (const b of state.buildings) {
          if (b.factionId === faction.id) {
            b.hp = Math.min(b.maxHp, b.hp + Math.round(b.maxHp * 0.3));
          }
        }
        pushFx(state, 'speech', hq?.x ?? originX, hq?.z ?? originZ, faction.colorHex, faction.id, {
          radius: 16,
          text: sp.name,
        });
      } else if (faction.archetypeId === 'builder' && cmd.slot === 's2') {
        faction.buffs.moveSpeedUntil = state.elapsedSec + 10;
        pushFx(state, 'speech', originX, originZ, faction.colorHex, faction.id, { radius: 18, text: sp.name });
      } else if (faction.archetypeId === 'organizer' && cmd.slot === 's1') {
        for (const u of state.units) {
          if (u.factionId === faction.id) {
            u.morale = u.maxMorale;
            u.stunUntil = 0;
            u.buffUntil = state.elapsedSec + 8;
            if (u.state === 'retreating') u.state = 'idle';
          }
        }
        pushFx(state, 'speech', originX, originZ, faction.colorHex, faction.id, { radius: 18, text: sp.name });
      } else if (faction.archetypeId === 'organizer' && cmd.slot === 's2') {
        faction.buffs.defenseUntil = state.elapsedSec + 10;
        pushFx(state, 'speech', originX, originZ, faction.colorHex, faction.id, { radius: 20, text: sp.name });
      } else if (faction.archetypeId === 'reformer' && cmd.slot === 's1') {
        faction.buffs.convertSpeedUntil = state.elapsedSec + 10;
        pushFx(state, 'speech', originX, originZ, faction.colorHex, faction.id, { radius: 18, text: sp.name });
      } else if (faction.archetypeId === 'reformer' && cmd.slot === 's2') {
        const mult = Math.max(1, faction.provincesHeld);
        faction.resources.funds += 90 * mult;
        faction.resources.materials += 60 * mult;
        pushFx(state, 'speech', hq?.x ?? originX, hq?.z ?? originZ, faction.colorHex, faction.id, {
          radius: 15,
          text: `+${90 * mult} Funds`,
        });
      } else if (faction.archetypeId === 'disruptor' && cmd.slot === 's1') {
        const radius = 14.5;
        for (const u of state.units) {
          if (
            u.factionId !== faction.id &&
            !areTreatyAllied(state, faction.id, u.factionId) &&
            dist(u.x, u.z, originX, originZ) <= radius
          ) {
            const rf = getFaction(state, u.factionId);
            const stunDur = hasPolicy(rf, 'chautari_mediation') ? 2.6 : 4.5;
            u.stunUntil = state.elapsedSec + stunDur;
            u.morale = Math.max(10, u.morale - 24);
          }
        }
        for (const p of state.provinces) {
          if (
            dist(p.x, p.z, originX, originZ) <= radius + 4 &&
            p.ownerFactionId !== faction.id &&
            !(p.ownerFactionId && areTreatyAllied(state, faction.id, p.ownerFactionId))
          ) {
            p.stunUntil = state.elapsedSec + 4.0;
            p.sentiment = Math.max(15, p.sentiment - 16);
          }
        }
        pushFx(state, 'speech', originX, originZ, faction.colorHex, faction.id, { radius, text: sp.name });
      } else if (faction.archetypeId === 'disruptor' && cmd.slot === 's2') {
        const radius = 15.5;
        for (const u of state.units) {
          if (
            u.factionId !== faction.id &&
            !areTreatyAllied(state, faction.id, u.factionId) &&
            dist(u.x, u.z, originX, originZ) <= radius
          ) {
            u.morale = Math.max(0, u.morale - 52);
            faction.stats.votersPersuaded += 4;
          }
        }
        pushFx(state, 'speech', originX, originZ, faction.colorHex, faction.id, { radius, text: sp.name });
      }

      pushHeadline(state, `${faction.name}: "${sp.headline}"`, faction.colorHex, 'SPEECH');
      return { ok: true };
    }

    case 'ping': {
      if (!Number.isFinite(cmd.x) || !Number.isFinite(cmd.z)) return { ok: false, error: 'Invalid ping' };
      const pos = clampToPlayable(cmd.x, cmd.z);
      pushFx(state, 'ping', pos.x, pos.z, faction.colorHex, faction.id, { radius: 8 });
      return { ok: true };
    }

    default:
      return { ok: false, error: 'Unknown command' };
  }
}

function findNearestDropoff(state: MatchSnapshot, factionId: string, x: number, z: number): BuildingState | null {
  let best: BuildingState | null = null;
  let bestD = Infinity;
  for (const b of state.buildings) {
    if (b.factionId === factionId && b.progress >= 1 && (b.type === 'hq' || b.type === 'tea_stall')) {
      const d = dist(x, z, b.x, b.z);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
  }
  return best;
}

function moveToward(u: UnitStateObj, tx: number, tz: number, speed: number, dt: number, stopDist: number): boolean {
  const dx = tx - u.x;
  const dz = tz - u.z;
  const d = Math.hypot(dx, dz);
  if (d <= stopDist) {
    u.vx = 0;
    u.vz = 0;
    return true;
  }
  const step = Math.min(d, speed * dt);
  const nx = dx / d;
  const nz = dz / d;
  u.vx = nx * speed;
  u.vz = nz * speed;
  u.x += nx * step;
  u.z += nz * step;
  u.yaw = Math.atan2(nx, nz);
  return d - step <= stopDist;
}

export function stepSimulation(state: MatchSnapshot, rawDt: number): void {
  if (state.phase !== 'active') return;
  const dt = Math.min(0.2, Math.max(0.001, rawDt));
  state.tick++;
  state.elapsedSec += dt;

  // 0a. Continuous Day-Night Cycle (dawn -> noon -> dusk -> alpine night)
  state.dayTimePhase = (state.dayTimePhase + dt / DAY_CYCLE_DURATION_SEC) % 1;

  // 0b. Dynamic Himalayan Weather Cycle with Forecast Warnings & Severe Regional Storms
  state.weatherRemainingSec -= dt;
  const nextWeatherIdx = (WEATHER_ORDER.indexOf(state.weather) + 1) % WEATHER_ORDER.length;
  const upcomingWeather = WEATHER_ORDER[nextWeatherIdx];

  if (
    !state.weatherForecast &&
    (upcomingWeather === 'blizzard' || upcomingWeather === 'flash_flood') &&
    state.weatherRemainingSec <= WEATHER_FORECAST_LEAD_SEC &&
    state.weatherRemainingSec > 0
  ) {
    const targetIds = upcomingWeather === 'blizzard' ? BLIZZARD_PROVINCES : FLOOD_PROVINCES;
    state.weatherForecast = {
      type: upcomingWeather,
      targetProvinceIds: [...targetIds],
      etaSec: state.weatherRemainingSec,
      totalSec: WEATHER_FORECAST_LEAD_SEC,
    };
    pushFx(state, 'storm_warning', -12, -10, upcomingWeather === 'blizzard' ? '#a8d8ff' : '#4ea8de', 'system', {
      radius: 24,
      text: upcomingWeather === 'blizzard' ? 'Blizzard Warning' : 'Flash Flood Warning',
    });
    pushHeadline(
      state,
      upcomingWeather === 'blizzard'
        ? `FORECAST: Heavy Himalayan Blizzard approaching ${targetIds.map((id) => id[0].toUpperCase() + id.slice(1)).join(' & ')} in ${Math.ceil(state.weatherRemainingSec)}s! Build Storm Shelters.`
        : `FORECAST: Glacial Flash Flood warning for ${targetIds.map((id) => id[0].toUpperCase() + id.slice(1)).join(', ')} in ${Math.ceil(state.weatherRemainingSec)}s!`,
      upcomingWeather === 'blizzard' ? '#a8d8ff' : '#4ea8de',
      'WEATHER'
    );
  }
  if (state.weatherForecast) {
    state.weatherForecast.etaSec = Math.max(0, state.weatherRemainingSec);
  }

  if (state.weatherRemainingSec <= 0) {
    state.weather = upcomingWeather;
    state.weatherForecast = null;
    state.weatherRemainingSec =
      state.weather === 'blizzard' || state.weather === 'flash_flood' ? 28 : WEATHER_DURATION_SEC;
    if (state.weather === 'blizzard') {
      state.activeStormProvinceIds = [...BLIZZARD_PROVINCES];
    } else if (state.weather === 'flash_flood') {
      state.activeStormProvinceIds = [...FLOOD_PROVINCES];
    } else {
      state.activeStormProvinceIds = [];
    }

    const msg =
      state.weather === 'blizzard'
        ? 'HEAVY BLIZZARD strikes the high ridges! Unsheltered rally marches halted & megaphone power cut by 55%.'
        : state.weather === 'flash_flood'
        ? 'GLACIAL FLASH FLOOD surges down northern basins! Unprotected marches halted & debates weakened by 50%.'
        : state.weather === 'monsoon'
        ? 'Monsoon squall rolls across the mid-hills! Road speed & megaphone range drop.'
        : state.weather === 'heatwave'
        ? 'Terai heatwave settles in — debates drain morale faster near the plains!'
        : 'Skies clear over the Himalayas — optimal rally visibility restored.';
    pushHeadline(
      state,
      msg,
      state.weather === 'blizzard'
        ? '#a8d8ff'
        : state.weather === 'flash_flood'
        ? '#4ea8de'
        : state.weather === 'monsoon'
        ? '#6cb8ff'
        : state.weather === 'heatwave'
        ? '#e87a4a'
        : '#f4c84d',
      'WEATHER'
    );
  }

  // Update province storm & shelter status flags
  for (const p of state.provinces) {
    const active = state.activeStormProvinceIds.includes(p.id);
    p.stormEffect =
      active && (state.weather === 'blizzard' || state.weather === 'flash_flood')
        ? state.weather
        : 'none';
    p.sheltered = state.buildings.some(
      (b) =>
        b.type === 'storm_shelter' &&
        b.progress >= 1 &&
        dist(b.x, b.z, p.x, p.z) <= STORM_SHELTER_RADIUS + 4
    );
    // Foxhole garrison supply drain for owned provinces (kept healthy by supply convoys)
    if (p.ownerFactionId) {
      const drainRate = (p.contested ? 2.4 : 0.95) * (p.stormEffect !== 'none' && !p.sheltered ? 1.5 : 1.0);
      p.garrisonSupplies = Math.max(0, p.garrisonSupplies - drainRate * dt);
      p.supplyStatus = p.garrisonSupplies <= 12 ? 'cut' : p.garrisonSupplies <= 35 ? 'low' : 'full';
      if (p.supplyStatus === 'cut' && !p.contested) {
        p.loyalty = Math.max(20, p.loyalty - 0.85 * dt);
      }
    } else {
      p.garrisonSupplies = Math.min(75, p.garrisonSupplies + 1.2 * dt);
      p.supplyStatus = 'full';
    }
  }

  // Expire NAP treaties & diplomatic proposals
  for (let i = state.treaties.length - 1; i >= 0; i--) {
    const tr = state.treaties[i];
    if (tr.expiresAtSec !== null && state.elapsedSec >= tr.expiresAtSec) {
      state.treaties.splice(i, 1);
      const fa = getFaction(state, tr.factionA);
      const fb = getFaction(state, tr.factionB);
      pushHeadline(
        state,
        `Non-Aggression Pact between ${fa?.name ?? 'Faction'} and ${fb?.name ?? 'Faction'} has expired.`,
        '#d99527',
        'TREATY'
      );
    }
  }
  for (let i = state.proposals.length - 1; i >= 0; i--) {
    if (state.elapsedSec >= state.proposals[i].expiresAtSec) {
      state.proposals.splice(i, 1);
    }
  }

  // Periodic lighthearted headline flavor
  if (state.tick % 480 === 220) {
    const line = SATIRICAL_EVENTS[(state.tick / 480 | 0) % SATIRICAL_EVENTS.length];
    pushHeadline(state, line, '#d99527', 'BREAKING');
  }

  // Periodic Election Dilemma for human players (every ~42s)
  if (state.tick % 420 === 280) {
    const ev = DILEMMA_EVENTS[((state.tick / 420) | 0) % DILEMMA_EVENTS.length];
    for (const f of state.factions) {
      if (f.isHuman && !f.defeated && !f.activeDilemma) {
        f.activeDilemma = {
          id: `dil_${state.nextFxId++}`,
          eventKey: ev.key,
          title: ev.title,
          prompt: ev.prompt,
          expiresAtSec: state.elapsedSec + 28,
          choiceA: ev.choiceA,
          choiceB: ev.choiceB,
        };
      }
    }
  }

  // Periodic Investigative Scandal targeting a leading or random active faction (~every 55s)
  if (state.tick >= 340 && state.tick % 550 === 340) {
    const alive = state.factions.filter((f) => !f.defeated && !f.activeScandal);
    if (alive.length > 0) {
      const sorted = [...alive].sort((a, b) => b.provincesHeld - a.provincesHeld || b.seats - a.seats);
      const roll = ((state.tick / 550) | 0) % 2 === 0;
      const victim = roll ? sorted[0] : alive[((state.tick / 550) | 0) % alive.length];
      const def = SCANDAL_EVENTS[((state.tick / 550) | 0) % SCANDAL_EVENTS.length];
      victim.activeScandal = {
        id: `scan_${state.nextFxId++}`,
        scandalKey: def.key,
        title: def.title,
        summary: def.summary,
        costFunds: def.costFunds,
        costGoodwill: def.costGoodwill,
        expiresAtSec: state.elapsedSec + 26,
        severity: def.severity,
      };
      pushHeadline(
        state,
        `INVESTIGATION: ${victim.name} hit by "${def.title}"! Damage control underway.`,
        '#e84c3d',
        'SCANDAL'
      );
    }
  }

  // 1. Passive income, policy timers, dilemma/scandal expiry & cooldown ticks
  for (const f of state.factions) {
    if (f.defeated) continue;
    f.speechCooldowns.s1 = Math.max(0, f.speechCooldowns.s1 - dt);
    f.speechCooldowns.s2 = Math.max(0, f.speechCooldowns.s2 - dt);
    f.rallyBoostCooldown = Math.max(0, f.rallyBoostCooldown - dt);
    f.broadcastSurgeCooldown = Math.max(0, f.broadcastSurgeCooldown - dt);
    f.referendumCooldownSec = Math.max(0, f.referendumCooldownSec - dt);

    for (const k of Object.keys(f.tradeCooldownMap)) {
      const next = f.tradeCooldownMap[k] - dt;
      if (next <= 0) delete f.tradeCooldownMap[k];
      else f.tradeCooldownMap[k] = next;
    }

    if (f.activeDilemma && state.elapsedSec >= f.activeDilemma.expiresAtSec) {
      f.activeDilemma = null;
    }

    if (f.activeScandal && state.elapsedSec >= f.activeScandal.expiresAtSec) {
      const sc = f.activeScandal;
      f.activeScandal = null;
      applyScandalFallout(state, f, sc.severity === 'major' ? 22 : 16, sc.severity === 'major' ? 16 : 11);
      pushHeadline(
        state,
        `${f.name} failed to answer "${sc.title}" in time — voter loyalty plunges!`,
        '#e84c3d',
        'SCANDAL'
      );
    }

    if (f.activeDebate && state.elapsedSec >= f.activeDebate.expiresAtSec) {
      const deb = f.activeDebate;
      f.activeDebate = null;
      const prov = state.provinces.find((p) => p.id === deb.provinceId);
      if (prov) prov.sentiment = Math.max(15, prov.sentiment - 6);
      pushHeadline(
        state,
        `${f.name} stepped away from the live ${deb.provinceName} Town-Hall podium.`,
        deb.rivalColorHex,
        'DEBATE'
      );
    }

    // Policy & Constitutional Reform ratification progression
    if (f.policyInProgress) {
      f.policyRemainingSec -= dt;
      if (f.policyRemainingSec <= 0) {
        const pid = f.policyInProgress;
        f.policyInProgress = null;
        f.policyRemainingSec = 0;
        if (!f.policies.includes(pid)) {
          f.policies.push(pid);
          f.stats.policiesEnacted++;
          recalcSupply(state);
          recalcProvinceTotals(state);
          const hq = state.buildings.find((b) => b.factionId === f.id && b.type === 'hq');
          pushFx(state, 'policy_complete', hq?.x ?? 0, hq?.z ?? 0, f.colorHex, f.id, {
            radius: 14,
            text: POLICY_DEFS[pid].label,
          });
          pushHeadline(state, `${f.name} enacts ${POLICY_DEFS[pid].label}!`, f.colorHex, 'POLICY');
        }
      }
    }

    // Note: Constitutional reform ratification is resolved by state.activeReferendum below
  }

  // 1b. Step Global Constitutional Reform Referendum Voting Phase
  if (state.activeReferendum) {
    const ref = state.activeReferendum;
    ref.remainingSec -= dt;
    const sponsor = getFaction(state, ref.sponsorFactionId);
    if (sponsor) {
      sponsor.reformRemainingSec = Math.max(0, ref.remainingSec);
    }
    if (!sponsor || sponsor.defeated) {
      if (sponsor) {
        sponsor.reformInProgress = null;
        sponsor.reformRemainingSec = 0;
      }
      state.activeReferendum = null;
    } else if (ref.remainingSec <= 0) {
      const yesCount = Object.values(ref.votes).filter((v) => v === 'yes').length;
      const rDef = CONSTITUTIONAL_REFORM_DEFS[ref.reformId];
      sponsor.reformInProgress = null;
      sponsor.reformRemainingSec = 0;
      state.activeReferendum = null;

      if (yesCount >= ref.threshold && !sponsor.constitutionalReform) {
        sponsor.constitutionalReform = ref.reformId;
        sponsor.stats.policiesEnacted++;
        recalcSupply(state);
        recalcProvinceTotals(state);
        const hq = state.buildings.find((b) => b.factionId === sponsor.id && b.type === 'hq');
        pushFx(state, 'reform_ratified', hq?.x ?? 0, hq?.z ?? 0, rDef.accentHex, sponsor.id, {
          radius: 22,
          text: rDef.label,
        });
        pushHeadline(
          state,
          `REFERENDUM PASSED (${yesCount}/${state.provinces.length})! ${sponsor.name} ratifies ${rDef.label}!`,
          rDef.accentHex,
          'REFORM'
        );
      } else {
        sponsor.referendumCooldownSec = REFERENDUM_COOLDOWN_SEC;
        const hq = state.buildings.find((b) => b.factionId === sponsor.id && b.type === 'hq');
        pushFx(state, 'referendum_failed', hq?.x ?? 0, hq?.z ?? 0, '#e84c3d', sponsor.id, {
          radius: 16,
          text: 'Referendum Defeated',
        });
        pushHeadline(
          state,
          `REFERENDUM FAILED (${yesCount}/${ref.threshold} needed): Voters reject ${sponsor.name}'s ${rDef.label}.`,
          '#e84c3d',
          'REFORM'
        );
      }
    }
  }

  // Re-open faction loop header for passive income (mirrors original block)
  for (const f of state.factions) {
    if (f.defeated) continue;

    // Treaty dividends: NAP gives +15% Funds, Coalition gives +20% Goodwill
    const hasNap = state.treaties.some(
      (t) => t.type === 'nap' && (t.factionA === f.id || t.factionB === f.id)
    );
    const hasCoalition = state.treaties.some(
      (t) => t.type === 'coalition' && (t.factionA === f.id || t.factionB === f.id)
    );

    // Province sentiment modifies passive income!
    const ownedProvs = state.provinces.filter((p) => p.ownerFactionId === f.id);
    const avgSent = ownedProvs.length
      ? ownedProvs.reduce((acc, p) => acc + p.sentiment, 0) / ownedProvs.length / 70
      : 1;
    const sentMult = Math.max(0.75, Math.min(1.35, avgSent));
    const fedIncomeMult = hasReform(f, 'federal_restructuring') ? 1.3 : 1.0;

    const fundsMult =
      (factionHasBonus(state, f.id, 'funds') ? 1.3 : 1) *
      (hasPolicy(f, 'mountain_irrigation') ? 1.25 : 1) *
      (hasNap ? 1.15 : 1) *
      fedIncomeMult *
      sentMult;
    const goodMult =
      (factionHasBonus(state, f.id, 'goodwill') ? 1.25 : 1) *
      (hasPolicy(f, 'agrarian_subsidies') ? 1.25 : 1) *
      (hasCoalition ? 1.2 : 1) *
      fedIncomeMult;
    const matMult =
      (factionHasBonus(state, f.id, 'materials') ? 1.25 : 1) *
      (hasPolicy(f, 'mountain_irrigation') ? 1.25 : 1) *
      fedIncomeMult;

    const botHandicap = f.isBot && f.difficulty === 'master' ? 1.3 : f.isBot && f.difficulty === 'fierce' ? 1.12 : 1;

    f.resources.funds += (3.2 + f.provincesHeld * 1.45) * fundsMult * botHandicap * dt;
    f.resources.materials += (1.8 + f.provincesHeld * 0.9) * matMult * botHandicap * dt;
    f.resources.goodwill += (2.4 + f.provincesHeld * 1.25) * goodMult * botHandicap * dt;
  }

  // 2. Building queues, upgrades, and Broadcast Tower auto-slogans
  for (const b of state.buildings) {
    const faction = getFaction(state, b.factionId);
    if (!faction || faction.defeated) continue;

    if (b.progress >= 1) {
      if (b.trainQueue.length > 0) {
        const item = b.trainQueue[0];
        item.remainingSec -= dt;
        if (item.remainingSec <= 0) {
          b.trainQueue.shift();
          const u = spawnUnit(state, faction, item.unitType, b.x + (b.rallyX > b.x ? 2.5 : -2.5), b.z + 2.5);
          u.targetX = b.rallyX;
          u.targetZ = b.rallyZ;
          u.state = 'moving';
          recalcSupply(state);
        }
      }

      if (b.upgradeInProgress) {
        b.upgradeRemainingSec -= dt;
        if (b.upgradeRemainingSec <= 0) {
          const up = b.upgradeInProgress;
          b.upgradeInProgress = null;
          b.upgradeRemainingSec = 0;
          if (!faction.upgrades.includes(up)) {
            faction.upgrades.push(up);
            if (up === 'chai_supply') {
              for (const u of state.units) {
                if (u.factionId === faction.id) {
                  u.maxMorale = Math.round(UNIT_DEFS[u.type].maxMorale * 1.2);
                  u.morale = Math.min(u.maxMorale, u.morale + 20);
                }
              }
            }
            pushFx(state, 'upgrade_complete', b.x, b.z, faction.colorHex, faction.id, {
              text: UPGRADE_DEFS[up].label,
            });
            pushHeadline(state, `${faction.name} adopted ${UPGRADE_DEFS[up].label}!`, faction.colorHex, 'POLICY');
          }
        }
      }

      if (b.type === 'tea_stall') {
        const healRate =
          (faction.upgrades.includes('chai_supply') ? 9.5 : 5.5) *
          (hasPolicy(faction, 'agrarian_subsidies') ? 1.3 : 1);
        for (const u of state.units) {
          if (u.factionId === faction.id && dist(u.x, u.z, b.x, b.z) < 8.5) {
            u.morale = Math.min(u.maxMorale, u.morale + healRate * dt);
            if (u.state === 'retreating' && u.morale >= u.maxMorale * 0.55) {
              u.state = 'idle';
            }
          }
        }
      }

      if (b.type === 'hq') {
        for (const u of state.units) {
          if (u.factionId === faction.id && dist(u.x, u.z, b.x, b.z) < 10.5) {
            u.morale = Math.min(u.maxMorale, u.morale + 8 * dt);
            if (u.state === 'retreating' && u.morale >= u.maxMorale * 0.5) {
              u.state = 'idle';
            }
          }
        }
      }

      if (b.type === 'storm_shelter') {
        for (const u of state.units) {
          if (u.factionId === faction.id && dist(u.x, u.z, b.x, b.z) <= STORM_SHELTER_RADIUS) {
            u.morale = Math.min(u.maxMorale, u.morale + 7.2 * dt);
            if (u.state === 'retreating' && u.morale >= u.maxMorale * 0.5) {
              u.state = 'idle';
            }
          }
        }
      }

      if (b.tierUpgradeInProgress) {
        b.tierUpgradeRemainingSec -= dt;
        if (b.tierUpgradeRemainingSec <= 0) {
          const prevTier = b.tier;
          const nextTier = Math.min(3, prevTier + 1) as 1 | 2 | 3;
          b.tierUpgradeInProgress = false;
          b.tierUpgradeRemainingSec = 0;
          b.tierUpgradeTotalSec = 0;
          b.tier = nextTier;
          const ratio = BUNKER_TIER_HP_MULT[nextTier] / BUNKER_TIER_HP_MULT[prevTier];
          b.maxHp = Math.round(b.maxHp * ratio);
          b.hp = Math.min(b.maxHp, Math.round(b.hp * ratio + b.maxHp * 0.25));
          recalcTrenchLinks(state);
          const bLabel = nextTier === 2 ? 'Tier 2 Reinforced Bunker' : 'Tier 3 Civic Bastion';
          pushFx(state, 'fortify_complete', b.x, b.z, faction.colorHex, faction.id, {
            radius: 10,
            text: `${bLabel}!`,
          });
          pushHeadline(
            state,
            `${faction.name} upgrades a ${BUILDING_DEFS[b.type].label} to ${bLabel}!`,
            faction.colorHex,
            'PROVINCE'
          );
        }
      }

      if (b.type === 'sandbag_ring') {
        const covRad = SANDBAG_COVER_RADIUS + (b.tier - 1) * 0.85;
        const supClear = 16 + (b.tier - 1) * 6;
        const moraleHeal = 2.1 + (b.tier - 1) * 1.1;
        for (const u of state.units) {
          if (u.factionId === faction.id && dist(u.x, u.z, b.x, b.z) <= covRad) {
            u.suppression = Math.max(0, u.suppression - supClear * dt);
            u.morale = Math.min(u.maxMorale, u.morale + moraleHeal * dt);
          }
        }
      }

      if (b.type === 'watch_post') {
        b.reconYaw = (b.reconYaw + dt * (0.65 + (b.tier - 1) * 0.22)) % (Math.PI * 2);
        const rad = WATCH_POST_INTEL_RADIUS * (1 + (b.tier - 1) * 0.14);
        const supClear = 22 + (b.tier - 1) * 8;
        for (const u of state.units) {
          if (u.factionId === faction.id && dist(u.x, u.z, b.x, b.z) <= rad) {
            u.suppression = Math.max(0, u.suppression - supClear * dt);
          }
        }
      }

      if (b.type === 'broadcast_tower' && state.tick % 16 === 0) {
        const linked = isTowerLinkedToWatchPost(state, faction.id, b.x, b.z);
        const towerRange =
          (hasPolicy(faction, 'fm_radio_network') ? 16.5 : 13.5) * (linked ? 1.3 : 1.0);
        const rival = state.units.find(
          (u) =>
            u.factionId !== faction.id &&
            !areTreatyAllied(state, faction.id, u.factionId) &&
            u.state !== 'retreating' &&
            dist(u.x, u.z, b.x, b.z) < towerRange
        );
        if (rival) {
          const cov = getCoverMitigationAt(state, rival.factionId, rival.x, rival.z);
          const coverMult = cov.inCover ? cov.mitigation : 1.0;
          rival.morale = Math.max(0, rival.morale - (hasPolicy(faction, 'fm_radio_network') ? 20 : 16) * coverMult);
          rival.suppression = Math.min(100, rival.suppression + (cov.inCover ? Math.max(4, 10 - cov.tier * 2) : 19));
          pushFx(state, 'megaphone', b.x, b.z, faction.colorHex, faction.id, {
            targetX: rival.x,
            targetZ: rival.z,
          });
        }
      }
    }
  }

  // 2b. Automated Foxhole-style Supply Convoy Trucks (HQ / Print Press -> Owned/Frontline Provinces)
  for (const f of state.factions) {
    if (f.defeated) continue;
    const myConvoys = state.convoys.filter((c) => c.factionId === f.id);
    if (myConvoys.length >= MAX_CONVOYS_PER_FACTION) continue;
    const offset = f.id.charCodeAt(f.id.length - 1) % CONVOY_INTERVAL_TICKS;
    if (state.tick < 50 || state.tick % CONVOY_INTERVAL_TICKS !== offset) continue;
    const origin = state.buildings.find(
      (b) => b.factionId === f.id && b.progress >= 1 && (b.type === 'hq' || b.type === 'print_press')
    );
    if (!origin) continue;
    const ownedProvs = state.provinces.filter((p) => p.ownerFactionId === f.id);
    const targetProv =
      ownedProvs.length > 0
        ? ownedProvs[(state.tick / CONVOY_INTERVAL_TICKS | 0) % ownedProvs.length]
        : [...state.provinces].sort((a, b) => dist(origin.x, origin.z, a.x, a.z) - dist(origin.x, origin.z, b.x, b.z))[0];
    if (!targetProv) continue;
    const cargoTypes: ResourceType[] = ['funds', 'materials', 'goodwill'];
    const cargoType = cargoTypes[((state.nextEntityId + f.provincesHeld) % 3)];
    const cargoAmount = cargoType === 'funds' ? 35 : cargoType === 'materials' ? 25 : 22;
    state.convoys.push({
      id: `cv_${state.nextEntityId++}`,
      factionId: f.id,
      fromBuildingId: origin.id,
      targetProvinceId: targetProv.id,
      x: origin.x,
      z: origin.z,
      yaw: Math.atan2(targetProv.x - origin.x, targetProv.z - origin.z),
      progress: 0,
      speed: 7.4 * (hasReform(f, 'executive_mandate') ? 1.2 : 1.0),
      cargoType,
      cargoAmount,
      stalled: false,
      sheltered: false,
      inBlizzard: false,
      brokenDown: false,
      breakdownRemainingSec: 0,
      breakdownCheckAccum: 0,
      intercepted: false,
      escortCount: 0,
      escortBonus: 0,
    });
  }

  for (let i = state.convoys.length - 1; i >= 0; i--) {
    const cv = state.convoys[i];
    const fac = getFaction(state, cv.factionId);
    const fromB = state.buildings.find((b) => b.id === cv.fromBuildingId);
    const destP = state.provinces.find((p) => p.id === cv.targetProvinceId);
    if (!fac || fac.defeated || !fromB || !destP) {
      state.convoys.splice(i, 1);
      continue;
    }
    const routeLen = Math.max(8, dist(fromB.x, fromB.z, destP.x, destP.z));
    const storm = isUnitInActiveStorm(state, cv.x, cv.z);
    cv.sheltered = isPointSheltered(state, fac.id, cv.x, cv.z);
    cv.inBlizzard = storm === 'blizzard';

    // Count friendly escorts (assigned to this convoy or nearby)
    let escorts = 0;
    for (const u of state.units) {
      if (u.factionId !== fac.id || u.state === 'retreating') continue;
      if (u.escortConvoyId === cv.id || dist(u.x, u.z, cv.x, cv.z) < 7.5) {
        escorts++;
      }
    }
    cv.escortCount = escorts;
    cv.escortBonus = Math.min(0.42, escorts * 0.18);

    // Handle active truck breakdown & blizzard breakdown probability
    if (cv.brokenDown) {
      cv.breakdownRemainingSec -= dt * (cv.sheltered ? 2.6 : 1.0) * (cv.escortCount > 0 ? 1.5 : 1.0);
      if (cv.breakdownRemainingSec <= 0) {
        cv.brokenDown = false;
        cv.breakdownRemainingSec = 0;
        cv.breakdownCheckAccum = 0;
        pushFx(state, 'convoy_repaired', cv.x, cv.z, '#7ce0a8', fac.id, {
          radius: 5,
          text: 'Back on road',
        });
      }
    } else if (cv.inBlizzard && !cv.sheltered) {
      cv.breakdownCheckAccum += dt;
      if (cv.breakdownCheckAccum >= 1.0) {
        cv.breakdownCheckAccum -= 1.0;
        if (Math.random() < CONVOY_BLIZZARD_BREAKDOWN_CHANCE_PER_SEC) {
          cv.brokenDown = true;
          cv.breakdownRemainingSec = CONVOY_AUTO_REPAIR_SEC;
          pushFx(state, 'convoy_breakdown', cv.x, cv.z, '#e84c3d', fac.id, {
            radius: 7,
            text: 'Truck Breakdown!',
          });
          pushHeadline(
            state,
            `LOGISTICS ALERT: ${fac.name} supply truck broke down in the ${destP.name} blizzard!`,
            '#e87a4a',
            'WEATHER'
          );
        }
      }
    } else {
      cv.breakdownCheckAccum = 0;
    }

    cv.stalled = cv.brokenDown || (storm !== 'none' && !cv.sheltered);
    // Foxhole convoy interdiction by nearby rival units
    cv.intercepted = state.units.some(
      (u) =>
        u.factionId !== fac.id &&
        !areTreatyAllied(state, fac.id, u.factionId) &&
        u.state !== 'retreating' &&
        dist(u.x, u.z, cv.x, cv.z) < 6.2
    );
    if (!cv.stalled) {
      const slowBarricade = state.buildings.some(
        (b) =>
          b.type === 'barricade' &&
          b.factionId !== fac.id &&
          !areTreatyAllied(state, fac.id, b.factionId) &&
          dist(b.x, b.z, cv.x, cv.z) < 4.5
      );
      const roadBoost = isOnHighwayCorridor(cv.z) ? 1.22 : 1.0;
      const securedBridgeBoost = BRIDGE_CROSSINGS.some(
        (br) =>
          dist(br.x, br.z, cv.x, cv.z) <= BRIDGE_SECURITY_RADIUS &&
          state.buildings.some(
            (b) =>
              b.progress >= 1 &&
              b.factionId === fac.id &&
              (b.type === 'sandbag_ring' || b.type === 'watch_post') &&
              dist(b.x, b.z, br.x, br.z) <= BRIDGE_SECURITY_RADIUS
          )
      )
        ? 1.25
        : 1.0;
      const interceptMult = cv.intercepted ? Math.min(0.92, 0.38 + cv.escortBonus * 1.15) : 1.0;
      const escortSpeedBoost = cv.escortCount > 0 ? 1.08 : 1.0;
      const speedMult =
        (state.weather === 'monsoon' ? 0.8 : 1.0) *
        (slowBarricade ? 0.4 : 1.0) *
        roadBoost *
        securedBridgeBoost *
        interceptMult *
        escortSpeedBoost;
      cv.progress += (cv.speed * speedMult * dt) / routeLen;
    }
    const t = Math.min(1, cv.progress);
    const nextX = fromB.x + (destP.x - fromB.x) * t;
    const nextZ = fromB.z + (destP.z - fromB.z) * t;
    cv.yaw = Math.atan2(destP.x - fromB.x, destP.z - fromB.z);
    if (Number.isFinite(nextX) && Number.isFinite(nextZ)) {
      const clampedCv = clampToPlayable(nextX, nextZ);
      cv.x = clampedCv.x;
      cv.z = clampedCv.z;
    }
    if (cv.progress >= 1) {
      fac.resources[cv.cargoType] += cv.cargoAmount;
      destP.garrisonSupplies = Math.min(100, destP.garrisonSupplies + 38);
      if (destP.ownerFactionId === fac.id) {
        destP.loyalty = Math.min(100, destP.loyalty + 6);
        destP.sentiment = Math.min(100, destP.sentiment + 3);
      }
      pushFx(state, 'convoy_delivered', destP.x, destP.z, fac.colorHex, fac.id, {
        radius: 5,
        text: `+${cv.cargoAmount} ${cv.cargoType} · +38 Sup`,
      });
      state.convoys.splice(i, 1);
    }
  }

  // 3a. Precompute linked trench network membership & garrisoned volley squad counts
  const trenchNetCounts = new Map<string, number>();
  for (const u of state.units) {
    const tStatus = getTrenchNetworkStatus(state, u.factionId, u.x, u.z, u.yaw);
    u.inTrenchNetwork = tStatus.inNetwork;
    u.trenchArcTier = tStatus.tier;
    u.fireArcYaw = tStatus.arcYaw;
    if (tStatus.inNetwork && tStatus.networkId && u.type !== 'volunteer' && u.state !== 'retreating') {
      const key = `${u.factionId}|${tStatus.networkId}`;
      trenchNetCounts.set(key, (trenchNetCounts.get(key) ?? 0) + 1);
    }
  }
  for (const u of state.units) {
    if (u.inTrenchNetwork) {
      const tStatus = getTrenchNetworkStatus(state, u.factionId, u.x, u.z, u.yaw);
      const key = tStatus.networkId ? `${u.factionId}|${tStatus.networkId}` : '';
      u.trenchVolleyCount = key ? trenchNetCounts.get(key) ?? 0 : 0;
    } else {
      u.trenchVolleyCount = 0;
    }
  }

  // 3. Unit behavior, gathering, building, megaphone debates
  for (const u of state.units) {
    const faction = getFaction(state, u.factionId);
    if (!faction || faction.defeated) continue;
    const def = UNIT_DEFS[u.type];

    u.attackCooldown = Math.max(0, u.attackCooldown - dt);

    if (state.elapsedSec < u.stunUntil) {
      u.vx = 0;
      u.vz = 0;
      continue;
    }

    const immuneMonsoon = hasPolicy(faction, 'federal_compact') || factionHasBonus(state, faction.id, 'defense');
    const unitStorm = isUnitInActiveStorm(state, u.x, u.z);
    u.sheltered = isPointSheltered(state, faction.id, u.x, u.z);
    u.inCover = isPointInCover(state, faction.id, u.x, u.z);
    u.nearWatchPost = isPointNearWatchPost(state, faction.id, u.x, u.z);
    const unitElev = groundHeightAt(u.x, u.z);
    u.highGround = unitElev >= 2.25;
    // Natural suppression decay (accelerated in cover & watchpost aura)
    const supDecay = (u.inCover ? 14 : 8) + (u.nearWatchPost ? 10 : 0);
    u.suppression = Math.max(0, u.suppression - supDecay * dt);
    // Pinned suppression slows movement (Foxhole mechanic)
    const pinMult = u.suppression >= 75 ? 0.45 : u.suppression >= 40 ? 0.72 : 1.0;
    const roadSpeedBoost = u.type === 'jeep' && isOnHighwayCorridor(u.z) ? 1.18 : 1.0;

    u.weatherHalted = unitStorm !== 'none' && !u.sheltered && u.state !== 'retreating';
    const weatherSpeedMult = u.weatherHalted
      ? 0
      : state.weather === 'monsoon' && !immuneMonsoon
      ? 0.78
      : 1.0;
    const weatherRangeMult =
      unitStorm !== 'none' && !u.sheltered
        ? 0.72
        : state.weather === 'monsoon' && !immuneMonsoon
        ? 0.8
        : 1.0;
    const stormDebateMult =
      unitStorm === 'blizzard' && !u.sheltered
        ? 0.45
        : unitStorm === 'flash_flood' && !u.sheltered
        ? 0.5
        : 1.0;
    const heatwaveDrainMult = state.weather === 'heatwave' ? 1.25 : 1.0;

    const speedBonus =
      (factionHasBonus(state, faction.id, 'speed') ? 1.2 : 1) *
      (hasPolicy(faction, 'ward_youth_corps') ? 1.2 : 1) *
      (hasReform(faction, 'executive_mandate') ? 1.2 : 1) *
      (state.elapsedSec < faction.buffs.moveSpeedUntil ? 1.48 : 1) *
      weatherSpeedMult *
      pinMult *
      roadSpeedBoost;
    const speed = def.speed * speedBonus;

    if (u.morale <= 0 && u.state !== 'retreating') {
      u.state = 'retreating';
      u.targetId = null;
      const home = findNearestDropoff(state, faction.id, u.x, u.z);
      if (home) {
        u.targetX = home.x;
        u.targetZ = home.z;
      }
    }

    if (u.state === 'retreating') {
      const home = findNearestDropoff(state, faction.id, u.x, u.z);
      if (home) {
        const arrived = moveToward(u, home.x, home.z, speed * 1.25, dt, 4.2);
        if (arrived) {
          u.morale = Math.min(u.maxMorale, u.morale + 18 * dt);
          if (u.morale >= u.maxMorale * 0.65) {
            u.state = 'idle';
          }
        }
      } else {
        u.morale = Math.min(u.maxMorale, u.morale + 6 * dt);
      }
      continue;
    }

    if (u.type === 'musician' && state.tick % 10 === 0) {
      const musHeal = hasPolicy(faction, 'chautari_mediation') ? 4.4 : 3.2;
      for (const ally of state.units) {
        if (ally.factionId === faction.id && ally.id !== u.id && dist(u.x, u.z, ally.x, ally.z) < 7.5) {
          ally.morale = Math.min(ally.maxMorale, ally.morale + musHeal);
          ally.suppression = Math.max(0, ally.suppression - 14);
        }
      }
    }

    if (u.state === 'gathering' && u.type === 'volunteer') {
      const node = state.nodes.find((n) => n.id === u.targetId && n.remaining > 0);
      if (!node) {
        u.state = 'idle';
        continue;
      }
      const arrived = moveToward(u, node.x, node.z, speed, dt, 2.3);
      if (arrived) {
        const cap = faction.upgrades.includes('grassroots_network') ? def.carryCap * 1.25 : def.carryCap;
        const rate =
          (faction.archetypeId === 'reformer' ? 11.5 : 8.5) *
          (faction.upgrades.includes('grassroots_network') ? 1.25 : 1);
        const take = Math.min(node.remaining, rate * dt, cap - u.carryAmount);
        node.remaining -= take;
        u.carryType = node.type;
        u.carryAmount += take;
        if (u.carryAmount >= cap || node.remaining <= 0) {
          u.state = 'returning';
        }
      }
      continue;
    }

    if (u.state === 'returning' && u.type === 'volunteer') {
      const drop = findNearestDropoff(state, faction.id, u.x, u.z);
      if (!drop) {
        u.state = 'idle';
        continue;
      }
      const arrived = moveToward(u, drop.x, drop.z, speed, dt, BUILDING_DEFS[drop.type].radius + 1.5);
      if (arrived) {
        if (u.carryType && u.carryAmount > 0) {
          let mult = 1;
          if (u.carryType === 'materials' && (factionHasBonus(state, faction.id, 'materials') || hasPolicy(faction, 'mountain_irrigation'))) mult = 1.25;
          if (u.carryType === 'funds' && (factionHasBonus(state, faction.id, 'funds') || hasPolicy(faction, 'mountain_irrigation'))) mult = 1.25;
          if (u.carryType === 'goodwill' && (factionHasBonus(state, faction.id, 'goodwill') || hasPolicy(faction, 'agrarian_subsidies'))) mult = 1.25;
          faction.resources[u.carryType] += Math.round(u.carryAmount * mult);
        }
        u.carryAmount = 0;
        const stillHasNode = u.targetId && state.nodes.some((n) => n.id === u.targetId && n.remaining > 0);
        u.state = stillHasNode ? 'gathering' : 'idle';
      }
      continue;
    }

    if (u.state === 'building' && u.type === 'volunteer') {
      const b = state.buildings.find((bl) => bl.id === u.targetId && bl.factionId === faction.id);
      if (!b || b.progress >= 1) {
        u.state = 'idle';
        u.targetId = null;
        continue;
      }
      const bDef = BUILDING_DEFS[b.type];
      const arrived = moveToward(u, b.x, b.z, speed, dt, bDef.radius + 1.3);
      if (arrived) {
        const buildMult =
          (faction.archetypeId === 'builder' ? 1.35 : 1.0) *
          (hasPolicy(faction, 'digital_governance') ? 1.33 : 1.0) *
          (state.elapsedSec < faction.buffs.buildSpeedUntil ? 2.0 : 1.0);
        b.progress = Math.min(1, b.progress + (dt / bDef.buildSec) * buildMult);
        b.hp = Math.min(b.maxHp, b.hp + (b.maxHp * 0.8 * dt) / bDef.buildSec);
        if (b.progress >= 1) {
          b.hp = b.maxHp;
          recalcSupply(state);
          if (b.type === 'sandbag_ring') recalcTrenchLinks(state);
          pushFx(state, 'build_complete', b.x, b.z, faction.colorHex, faction.id, { text: bDef.label });
          u.state = 'idle';
        }
      }
      continue;
    }

    const rangeBonus =
      (faction.upgrades.includes('loudspeakers') ? 1.5 : 0) +
      (hasPolicy(faction, 'fm_radio_network') ? 2.1 : 0) +
      (u.inCover ? 1.6 : 0) +
      (u.nearWatchPost ? 1.4 : 0) +
      (u.highGround ? 1.5 : 0);
    const effectiveRange = (def.range + rangeBonus) * weatherRangeMult;

    if (u.state === 'debating') {
      const rivalUnit = state.units.find(
        (ru) =>
          ru.id === u.targetId &&
          ru.factionId !== faction.id &&
          !areTreatyAllied(state, faction.id, ru.factionId) &&
          ru.state !== 'retreating'
      );
      const rivalBldg = state.buildings.find(
        (rb) =>
          rb.id === u.targetId &&
          rb.factionId !== faction.id &&
          !areTreatyAllied(state, faction.id, rb.factionId)
      );

      if (rivalUnit) {
        const d = dist(u.x, u.z, rivalUnit.x, rivalUnit.z);
        if (d > effectiveRange) {
          moveToward(u, rivalUnit.x, rivalUnit.z, speed, dt, effectiveRange * 0.85);
        } else {
          u.yaw = Math.atan2(rivalUnit.x - u.x, rivalUnit.z - u.z);
          if (u.attackCooldown <= 0) {
            const inFireArc =
              u.inTrenchNetwork &&
              isPointInDirectionalArc(
                u.x,
                u.z,
                u.fireArcYaw,
                TRENCH_FIRE_ARC_HALF_ANGLE,
                rivalUnit.x,
                rivalUnit.z
              );
            const volleyActive =
              inFireArc && u.trenchVolleyCount >= TRENCH_SUPPRESSIVE_VOLLEY_MIN_UNITS;
            u.attackCooldown = volleyActive ? def.cooldown * TRENCH_VOLLEY_COOLDOWN_MULT : def.cooldown;
            const rFac = getFaction(state, rivalUnit.factionId);
            const rivalElev = groundHeightAt(rivalUnit.x, rivalUnit.z);
            const highGroundMult = unitElev - rivalElev >= HIGH_GROUND_ELEV_DELTA ? 1.18 : 1.0;
            const arcMult = inFireArc
              ? TRENCH_FIRE_ARC_BONUS_MULT + Math.max(0, u.trenchArcTier - 1) * 0.08
              : 1.0;
            const supPenalty = u.suppression >= 75 ? 0.65 : u.suppression >= 40 ? 0.85 : 1.0;
            const pwr =
              def.persuasion *
              (faction.upgrades.includes('loudspeakers') ? 1.25 : 1) *
              (hasPolicy(faction, 'fm_radio_network') ? 1.2 : 1) *
              (hasReform(faction, 'executive_mandate') ? 1.22 : 1) *
              (faction.archetypeId === 'disruptor' ? 1.15 : 1) *
              stormDebateMult *
              heatwaveDrainMult *
              highGroundMult *
              arcMult *
              supPenalty;
            let defMult = 1;
            if (rFac) {
              if (factionHasBonus(state, rFac.id, 'defense')) defMult *= 0.8;
              if (hasPolicy(rFac, 'chautari_mediation')) defMult *= 0.78;
              if (state.elapsedSec < rFac.buffs.defenseUntil) defMult *= 0.65;
            }
            if (rivalUnit.type === 'banner') defMult *= 0.78;
            const rCov = getCoverMitigationAt(state, rivalUnit.factionId, rivalUnit.x, rivalUnit.z);
            if (rCov.inCover) defMult *= rCov.mitigation;
            rivalUnit.morale = Math.max(0, rivalUnit.morale - pwr * defMult);
            const baseSup = rCov.inCover ? Math.max(3, 9 - rCov.tier * 2) : 16;
            rivalUnit.suppression = Math.min(
              100,
              rivalUnit.suppression + baseSup + (volleyActive ? TRENCH_VOLLEY_SUPPRESSION_BONUS : inFireArc ? 4 : 0)
            );
            faction.stats.votersPersuaded += 1;
            pushFx(
              state,
              volleyActive ? 'suppressive_volley' : 'megaphone',
              u.x,
              u.z,
              volleyActive ? '#f4c84d' : faction.colorHex,
              faction.id,
              {
                targetX: rivalUnit.x,
                targetZ: rivalUnit.z,
              }
            );
          }
        }
        continue;
      }

      if (rivalBldg) {
        const bRad = BUILDING_DEFS[rivalBldg.type].radius;
        const d = dist(u.x, u.z, rivalBldg.x, rivalBldg.z);
        if (d > effectiveRange + bRad) {
          moveToward(u, rivalBldg.x, rivalBldg.z, speed, dt, effectiveRange + bRad * 0.7);
        } else {
          u.yaw = Math.atan2(rivalBldg.x - u.x, rivalBldg.z - u.z);
          if (u.attackCooldown <= 0) {
            u.attackCooldown = def.cooldown;
            const dmg =
              def.persuasion *
              1.15 *
              (hasPolicy(faction, 'fm_radio_network') ? 1.2 : 1) *
              (hasReform(faction, 'executive_mandate') ? 1.22 : 1) *
              stormDebateMult;
            rivalBldg.hp -= dmg;
            pushFx(state, 'megaphone', u.x, u.z, faction.colorHex, faction.id, {
              targetX: rivalBldg.x,
              targetZ: rivalBldg.z,
            });
            if (rivalBldg.hp <= 0) {
              handleBuildingCollapsed(state, rivalBldg, faction);
            }
          }
        }
        continue;
      }

      u.state = 'idle';
      u.targetId = null;
    }

    // Escort convoy behavior: follow assigned friendly convoy & debate nearby interceptors
    if (u.escortConvoyId) {
      const cv = state.convoys.find((c) => c.id === u.escortConvoyId && c.factionId === faction.id);
      if (!cv) {
        u.escortConvoyId = null;
        u.targetId = null;
        u.targetX = null;
        u.targetZ = null;
        u.state = 'idle';
      } else {
        const escortRange = effectiveRange + 2.0;
        const interceptor =
          u.type !== 'volunteer'
            ? state.units.find(
                (ru) =>
                  ru.factionId !== faction.id &&
                  !areTreatyAllied(state, faction.id, ru.factionId) &&
                  ru.state !== 'retreating' &&
                  dist(ru.x, ru.z, cv.x, cv.z) <= escortRange
              )
            : undefined;
        if (interceptor && dist(u.x, u.z, interceptor.x, interceptor.z) <= effectiveRange) {
          u.yaw = Math.atan2(interceptor.x - u.x, interceptor.z - u.z);
          if (u.attackCooldown <= 0) {
            u.attackCooldown = def.cooldown;
            const rCov = getCoverMitigationAt(state, interceptor.factionId, interceptor.x, interceptor.z);
            const coverMult = rCov.inCover ? rCov.mitigation : 1.0;
            const pwr = def.persuasion * (faction.upgrades.includes('loudspeakers') ? 1.25 : 1) * coverMult;
            interceptor.morale = Math.max(0, interceptor.morale - pwr);
            interceptor.suppression = Math.min(100, interceptor.suppression + (rCov.inCover ? 5 : 15));
            pushFx(state, 'megaphone', u.x, u.z, faction.colorHex, faction.id, {
              targetX: interceptor.x,
              targetZ: interceptor.z,
            });
          }
        } else {
          const offsetAngle = (u.id.charCodeAt(u.id.length - 1) % 6) * (Math.PI / 3);
          const followX = cv.x + Math.cos(offsetAngle) * 3.1;
          const followZ = cv.z + Math.sin(offsetAngle) * 3.1;
          moveToward(u, followX, followZ, speed * 1.08, dt, 1.4);
          u.state = 'moving';
        }
      }
    } else if (u.state === 'moving' && u.targetX !== null && u.targetZ !== null) {
      const arrived = moveToward(u, u.targetX, u.targetZ, speed, dt, 0.75);
      if (arrived) {
        u.state = 'idle';
        u.targetX = null;
        u.targetZ = null;
      }
    }

    if (u.state === 'idle' && u.type !== 'volunteer') {
      const nearRival = state.units.find((ru) => {
        if (
          ru.factionId === faction.id ||
          areTreatyAllied(state, faction.id, ru.factionId) ||
          ru.state === 'retreating'
        ) {
          return false;
        }
        const d = dist(u.x, u.z, ru.x, ru.z);
        if (d <= effectiveRange) return true;
        // Garrisoned trench units automatically scan +2.5m further inside their directional fire arc
        if (
          u.inTrenchNetwork &&
          d <= effectiveRange + 2.5 &&
          isPointInDirectionalArc(u.x, u.z, u.fireArcYaw, TRENCH_FIRE_ARC_HALF_ANGLE, ru.x, ru.z)
        ) {
          return true;
        }
        return false;
      });
      if (nearRival) {
        u.yaw = Math.atan2(nearRival.x - u.x, nearRival.z - u.z);
        if (u.attackCooldown <= 0) {
          const inFireArc =
            u.inTrenchNetwork &&
            isPointInDirectionalArc(
              u.x,
              u.z,
              u.fireArcYaw,
              TRENCH_FIRE_ARC_HALF_ANGLE,
              nearRival.x,
              nearRival.z
            );
          const volleyActive =
            inFireArc && u.trenchVolleyCount >= TRENCH_SUPPRESSIVE_VOLLEY_MIN_UNITS;
          u.attackCooldown = volleyActive ? def.cooldown * TRENCH_VOLLEY_COOLDOWN_MULT : def.cooldown;
          const rElev = groundHeightAt(nearRival.x, nearRival.z);
          const hgMult = unitElev - rElev >= HIGH_GROUND_ELEV_DELTA ? 1.18 : 1.0;
          const arcMult = inFireArc
            ? TRENCH_FIRE_ARC_BONUS_MULT + Math.max(0, u.trenchArcTier - 1) * 0.08
            : 1.0;
          const rCov = getCoverMitigationAt(state, nearRival.factionId, nearRival.x, nearRival.z);
          const coverMult = rCov.inCover ? rCov.mitigation : 1.0;
          const pwr =
            def.persuasion *
            (faction.upgrades.includes('loudspeakers') ? 1.25 : 1) *
            (hasReform(faction, 'executive_mandate') ? 1.22 : 1) *
            stormDebateMult *
            heatwaveDrainMult *
            hgMult *
            arcMult *
            coverMult;
          nearRival.morale = Math.max(0, nearRival.morale - pwr * 0.85);
          const baseSup = rCov.inCover ? Math.max(3, 8 - rCov.tier * 2) : 13;
          nearRival.suppression = Math.min(
            100,
            nearRival.suppression + baseSup + (volleyActive ? TRENCH_VOLLEY_SUPPRESSION_BONUS : inFireArc ? 4 : 0)
          );
          pushFx(
            state,
            volleyActive ? 'suppressive_volley' : 'megaphone',
            u.x,
            u.z,
            volleyActive ? '#f4c84d' : faction.colorHex,
            faction.id,
            {
              targetX: nearRival.x,
              targetZ: nearRival.z,
            }
          );
        }
      }
    }

    if (factionHasBonus(state, faction.id, 'morale') || hasPolicy(faction, 'chautari_mediation')) {
      u.morale = Math.min(u.maxMorale, u.morale + 1.5 * dt);
    }

    for (const other of state.units) {
      if (other.id === u.id) continue;
      const dx = u.x - other.x;
      const dz = u.z - other.z;
      const d = Math.hypot(dx, dz);
      const minSep = u.type === 'jeep' || other.type === 'jeep' ? 1.65 : 1.05;
      if (d > 0.001 && d < minSep) {
        const push = (minSep - d) * 2.2 * dt;
        u.x += (dx / d) * push;
        u.z += (dz / d) * push;
      }
    }

    const cl = clampToPlayable(
      Number.isFinite(u.x) ? u.x : 0,
      Number.isFinite(u.z) ? u.z : 0
    );
    u.x = cl.x;
    u.z = cl.z;
    if (!Number.isFinite(u.morale)) u.morale = u.maxMorale * 0.5;
    if (!Number.isFinite(u.suppression)) u.suppression = 0;
  }

  // 3b. Recompute spotted enemy intel tags from friendly vision & watchpost recon cones
  const completedWatchPosts = state.buildings.filter((b) => b.type === 'watch_post' && b.progress >= 1);
  for (const target of state.units) {
    const spotted: string[] = [];
    for (const f of state.factions) {
      if (f.defeated || f.id === target.factionId) continue;
      let seen = false;
      for (const wp of completedWatchPosts) {
        if (wp.factionId === f.id && isPointInWatchPostRecon(wp, target.x, target.z)) {
          seen = true;
          break;
        }
      }
      if (!seen) {
        for (const watcher of state.units) {
          if (watcher.factionId !== f.id) continue;
          const vRange = UNIT_VISION_RANGE + (watcher.highGround ? 3.5 : 0);
          if (dist(watcher.x, watcher.z, target.x, target.z) <= vRange) {
            seen = true;
            break;
          }
        }
      }
      if (seen) spotted.push(f.id);
    }
    target.spottedByFactionIds = spotted;
  }

  // 3c. Harden faction resources against NaN or negative drift
  for (const f of state.factions) {
    f.resources.funds = Number.isFinite(f.resources.funds) ? Math.max(0, f.resources.funds) : 0;
    f.resources.materials = Number.isFinite(f.resources.materials) ? Math.max(0, f.resources.materials) : 0;
    f.resources.goodwill = Number.isFinite(f.resources.goodwill) ? Math.max(0, f.resources.goodwill) : 0;
  }

  // 4. Province Hub Capture & Real-Time Voter Sentiment/Turnout Logic
  let ownerChanged = false;
  for (const p of state.provinces) {
    const weights: Record<string, number> = {};
    let totalPresent = 0;
    for (const u of state.units) {
      if (u.state === 'retreating') continue;
      if (dist(u.x, u.z, p.x, p.z) <= CAPTURE_RADIUS) {
        const fac = getFaction(state, u.factionId);
        if (!fac || fac.defeated) continue;
        totalPresent++;
        const upMult = fac.upgrades.includes('printed_manifestos') ? 1.3 : 1;
        const refMult = fac.archetypeId === 'reformer' ? 1.2 : 1;
        const polMult =
          (hasPolicy(fac, 'ward_youth_corps') ? 1.15 : 1) *
          (hasPolicy(fac, 'civic_livestream') ? 1.15 : 1) *
          (hasReform(fac, 'proportional_rep') ? 0.85 : 1);
        const spMult = state.elapsedSec < fac.buffs.convertSpeedUntil ? 2.0 : 1;
        weights[u.factionId] = (weights[u.factionId] ?? 0) + UNIT_DEFS[u.type].capturePower * upMult * refMult * polMult * spMult;
      }
    }

    const contenders = Object.entries(weights).sort((a, b) => b[1] - a[1]);
    p.contested = contenders.length >= 2 && contenders[1][1] > contenders[0][1] * 0.35;

    // Update live Turnout & Sentiment for the 3D heatmap
    const turnoutTarget = Math.min(100, 34 + totalPresent * 11 + (p.contested ? 22 : 0) + (p.belt === 'terai' ? 12 : 0));
    p.turnout = p.turnout + (turnoutTarget - p.turnout) * Math.min(1, dt * 0.55);

    if (p.contested) {
      p.sentiment = Math.max(12, p.sentiment - 3.6 * dt);
    } else if (p.ownerFactionId) {
      const ownFac = getFaction(state, p.ownerFactionId);
      const drift =
        (hasPolicy(ownFac, 'federal_compact') ? 3.2 : 1.0) *
        (hasReform(ownFac, 'federal_restructuring') ? 1.25 : 1.0);
      p.sentiment = Math.min(96, p.sentiment + drift * dt);
      if ((hasPolicy(ownFac, 'federal_compact') || hasReform(ownFac, 'federal_restructuring')) && contenders.length === 0) {
        p.loyalty = Math.min(100, p.loyalty + (hasReform(ownFac, 'federal_restructuring') ? 2.5 : 2.0) * dt);
      }
    } else {
      // Unclaimed provinces drift gently toward uncertain swing range
      p.sentiment = p.sentiment + (46 - p.sentiment) * dt * 0.08;
    }
    p.moodLabel = computeMoodLabel(p.sentiment, p.contested);

    if (contenders.length > 0 && !p.contested && state.elapsedSec >= p.stunUntil) {
      const [topId, topPower] = contenders[0];
      const topFac = getFaction(state, topId);
      const secondPower = contenders[1]?.[1] ?? 0;
      const netRate = Math.min(28, (topPower - secondPower) * 4.8);

      if (p.capturingFactionId === topId) {
        p.loyalty = Math.min(100, p.loyalty + netRate * dt);
        if (p.loyalty >= 100 && p.ownerFactionId !== topId) {
          p.ownerFactionId = topId;
          p.sentiment = Math.max(66, p.sentiment);
          ownerChanged = true;
          if (topFac) {
            topFac.stats.provincesCaptured++;
            topFac.resources.funds += 65;
            topFac.resources.goodwill += 35;
            pushFx(state, 'capture', p.x, p.z, topFac.colorHex, topId, {
              radius: CAPTURE_RADIUS + 3,
              text: `${p.name} won!`,
            });
            pushHeadline(
              state,
              `${topFac.name} wins ${p.name} Province (${p.capital}) · ${p.bonusLabel}!`,
              topFac.colorHex,
              'PROVINCE'
            );
          }
        }
      } else {
        p.loyalty = Math.max(0, p.loyalty - netRate * 1.15 * dt);
        p.sentiment = Math.max(15, p.sentiment - 4.0 * dt);
        if (p.loyalty <= 0) {
          p.capturingFactionId = topId;
          if (p.ownerFactionId !== null) {
            p.ownerFactionId = null;
            ownerChanged = true;
          }
        }
      }
    }
  }

  if (ownerChanged) {
    recalcProvinceTotals(state);
  }

  // Trigger a Televised Town-Hall Debate when rival factions clash in a contested province
  if (state.tick >= 150 && state.tick % 360 === 150) {
    const contestedProv = state.provinces.find((p) => p.contested);
    if (contestedProv) {
      const presentIds = new Set<string>();
      for (const u of state.units) {
        if (u.state !== 'retreating' && dist(u.x, u.z, contestedProv.x, contestedProv.z) <= CAPTURE_RADIUS + 4) {
          presentIds.add(u.factionId);
        }
      }
      for (const f of state.factions) {
        if (!f.isHuman || f.defeated || f.activeDebate || !presentIds.has(f.id)) continue;
        const rivalId = Array.from(presentIds).find(
          (id) => id !== f.id && !areTreatyAllied(state, f.id, id)
        );
        const rival = rivalId ? getFaction(state, rivalId) : undefined;
        if (!rival || rival.defeated) continue;
        const prompt = TOWN_HALL_PROMPTS[(state.tick + contestedProv.name.length) % TOWN_HALL_PROMPTS.length];
        f.activeDebate = {
          id: `deb_${state.nextFxId++}`,
          provinceId: contestedProv.id,
          provinceName: contestedProv.name,
          rivalFactionId: rival.id,
          rivalName: rival.name,
          rivalColorHex: rival.colorHex,
          round: 1,
          totalRounds: 3,
          playerEnthusiasm: 50,
          rivalEnthusiasm: 50,
          question: prompt.question,
          options: prompt.options,
          expiresAtSec: state.elapsedSec + 28,
        };
        pushHeadline(
          state,
          `LIVE TV: ${f.name} vs ${rival.name} Town-Hall Debate erupts in ${contestedProv.name}!`,
          '#f4c84d',
          'DEBATE'
        );
      }
    }
  }

  // 5. Victory / Majority Mandate Check (supports Joint-Ticket Coalitions pooling provinces!)
  const aliveFactions = state.factions.filter((f) => !f.defeated);
  if (aliveFactions.length === 1 && state.factions.length > 1) {
    state.winnerFactionId = aliveFactions[0].id;
    state.phase = 'ended';
    pushHeadline(
      state,
      `${aliveFactions[0].name} wins by sweeping all rival headquarters!`,
      aliveFactions[0].colorHex,
      'BREAKING'
    );
    return;
  }

  // Score each coalition group (or solo faction)
  const seenGroupKeys = new Set<string>();
  let bestGroup: { lead: FactionState; members: FactionState[]; held: number; seats: number } | null = null;
  for (const f of aliveFactions) {
    const members = getCoalitionGroup(state, f.id).sort((a, b) => b.provincesHeld - a.provincesHeld || b.seats - a.seats);
    const key = members.map((m) => m.id).sort().join('|');
    if (seenGroupKeys.has(key)) continue;
    seenGroupKeys.add(key);
    const held = members.reduce((sum, m) => sum + m.provincesHeld, 0);
    const seats = members.reduce((sum, m) => sum + m.seats, 0);
    if (held >= state.victoryTarget) {
      if (!bestGroup || held > bestGroup.held || (held === bestGroup.held && seats > bestGroup.seats)) {
        bestGroup = { lead: members[0], members, held, seats };
      }
    }
  }

  if (bestGroup) {
    const isCoalition = bestGroup.members.length > 1;
    const label = isCoalition ? bestGroup.members.map((m) => m.name).join(' + ') : bestGroup.lead.name;
    if (state.majorityFactionId === bestGroup.lead.id) {
      state.majorityHoldSec += dt;
      if (state.majorityHoldSec >= state.majorityHoldRequired) {
        state.winnerFactionId = bestGroup.lead.id;
        state.winnerCoalitionIds = isCoalition ? bestGroup.members.map((m) => m.id) : undefined;
        state.phase = 'ended';
        pushHeadline(
          state,
          isCoalition
            ? `COALITION MANDATE! ${label} win jointly with ${bestGroup.held}/7 Provinces!`
            : `MANDATE SECURED! ${label} wins with ${bestGroup.held}/7 Provinces!`,
          bestGroup.lead.colorHex,
          'BREAKING'
        );
      }
    } else {
      state.majorityFactionId = bestGroup.lead.id;
      state.majorityHoldSec = 0;
      pushHeadline(
        state,
        `${label} holds ${bestGroup.held}/${state.victoryTarget} Provinces — Mandate countdown started!`,
        bestGroup.lead.colorHex,
        isCoalition ? 'TREATY' : 'BREAKING'
      );
    }
  } else {
    state.majorityFactionId = null;
    state.majorityHoldSec = Math.max(0, state.majorityHoldSec - dt * 0.5);
  }
}

function handleBuildingCollapsed(state: MatchSnapshot, b: BuildingState, attacker: FactionState): void {
  const idx = state.buildings.indexOf(b);
  if (idx >= 0) state.buildings.splice(idx, 1);

  if (b.type === 'hq') {
    const victim = getFaction(state, b.factionId);
    if (victim) {
      victim.defeated = true;
      state.treaties = state.treaties.filter((t) => t.factionA !== victim.id && t.factionB !== victim.id);
      state.proposals = state.proposals.filter(
        (pr) => pr.fromFactionId !== victim.id && pr.toFactionId !== victim.id
      );
      pushHeadline(
        state,
        `${attacker.name} overwhelmed ${victim.name}'s HQ — campaign concedes gracefully!`,
        attacker.colorHex,
        'BREAKING'
      );
      pushFx(state, 'capture', b.x, b.z, attacker.colorHex, attacker.id, {
        radius: 12,
        text: `${victim.name} conceded`,
      });
    }
  }
  if (b.type === 'sandbag_ring') recalcTrenchLinks(state);
  recalcSupply(state);
}
