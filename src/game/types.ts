export type GameMode = 'skirmish' | 'campaign' | 'multiplayer';
export type Difficulty = 'calm' | 'standard' | 'fierce' | 'master';
export type ArchetypeId = 'builder' | 'organizer' | 'reformer' | 'disruptor';
export type EmblemShape = 'sun' | 'diamond' | 'mountain' | 'lotus';
export type BeltType = 'himal' | 'pahad' | 'terai';
export type HeatmapLens = 'off' | 'sentiment' | 'turnout' | 'weather' | 'logistics';
export type WeatherType = 'clear' | 'monsoon' | 'heatwave' | 'blizzard' | 'flash_flood';

export type ProvinceId =
  | 'sudurpashchim'
  | 'karnali'
  | 'lumbini'
  | 'gandaki'
  | 'bagmati'
  | 'madhesh'
  | 'koshi';

export type ProvinceBonusType =
  | 'materials'
  | 'defense'
  | 'morale'
  | 'speed'
  | 'funds'
  | 'seats'
  | 'goodwill';

export type ResourceType = 'funds' | 'materials' | 'goodwill';

export type BuildingType =
  | 'hq'
  | 'rally_stage'
  | 'tea_stall'
  | 'print_press'
  | 'broadcast_tower'
  | 'barricade'
  | 'storm_shelter'
  | 'tv_studio'
  | 'sandbag_ring'
  | 'watch_post';

export type UnitType =
  | 'volunteer'
  | 'orator'
  | 'musician'
  | 'banner'
  | 'jeep'
  | 'hero';

export type UnitStateMode =
  | 'idle'
  | 'moving'
  | 'gathering'
  | 'returning'
  | 'building'
  | 'debating'
  | 'retreating';

export type UpgradeId =
  | 'loudspeakers'
  | 'printed_manifestos'
  | 'grassroots_network'
  | 'chai_supply';

export type PolicyBranch = 'agrarian' | 'digital' | 'civic';

export type PolicyId =
  | 'agrarian_subsidies'
  | 'mountain_irrigation'
  | 'self_reliant_valley'
  | 'digital_governance'
  | 'fm_radio_network'
  | 'civic_livestream'
  | 'national_broadcast_studio'
  | 'ward_youth_corps'
  | 'chautari_mediation'
  | 'federal_compact';

export type ConstitutionalReformId =
  | 'federal_restructuring'
  | 'proportional_rep'
  | 'executive_mandate';

export type TreatyType = 'nap' | 'coalition';

export type HeadlineCategory =
  | 'BREAKING'
  | 'SCANDAL'
  | 'TREATY'
  | 'PROVINCE'
  | 'POLICY'
  | 'WEATHER'
  | 'SPEECH'
  | 'DEBATE'
  | 'BROADCAST'
  | 'REFORM';

export type FlagPattern = 'pennant' | 'bicolor' | 'tricolor' | 'stripes' | 'chevron';
export type PartySymbol =
  | 'sun'
  | 'lotus'
  | 'mountain'
  | 'diamond'
  | 'kettle'
  | 'megaphone'
  | 'drum'
  | 'marigold';

export interface FlagDesign {
  primaryHex: string;
  accentHex: string;
  pattern: FlagPattern;
  symbol: PartySymbol;
}

export type DebateChoiceStyle = 'facts' | 'wit' | 'promise';

export interface ActiveTownHall {
  id: string;
  provinceId: ProvinceId;
  provinceName: string;
  rivalFactionId: string;
  rivalName: string;
  rivalColorHex: string;
  round: number;
  totalRounds: number;
  playerEnthusiasm: number;
  rivalEnthusiasm: number;
  question: string;
  options: Array<{
    style: DebateChoiceStyle;
    label: string;
    retort: string;
  }>;
  lastFeedback?: string;
  expiresAtSec: number;
}

export interface ActiveDilemma {
  id: string;
  eventKey: string;
  title: string;
  prompt: string;
  provinceId?: ProvinceId;
  expiresAtSec: number;
  choiceA: { label: string; effectText: string };
  choiceB: { label: string; effectText: string };
}

export interface ActiveScandal {
  id: string;
  scandalKey: string;
  title: string;
  summary: string;
  costFunds: number;
  costGoodwill: number;
  expiresAtSec: number;
  severity: 'moderate' | 'major';
}

export interface TreatyRecord {
  id: string;
  type: TreatyType;
  factionA: string;
  factionB: string;
  startedAtSec: number;
  expiresAtSec: number | null; // null = permanent until broken (coalition)
}

export interface DiplomaticProposal {
  id: string;
  fromFactionId: string;
  toFactionId: string;
  type: TreatyType;
  expiresAtSec: number;
}

export interface Vec2 {
  x: number;
  z: number;
}

export interface ResourceBag {
  funds: number;
  materials: number;
  goodwill: number;
}

export interface FactionState {
  id: string;
  name: string;
  partyTitle: string;
  archetypeId: ArchetypeId;
  colorHex: string;
  emblemShape: EmblemShape;
  flagDesign?: FlagDesign;
  isHuman: boolean;
  isBot: boolean;
  difficulty?: Difficulty;
  connected: boolean;
  resources: ResourceBag;
  supplyUsed: number;
  supplyMax: number;
  upgrades: UpgradeId[];
  policies: PolicyId[];
  policyInProgress: PolicyId | null;
  policyRemainingSec: number;
  policyTotalSec: number;
  constitutionalReform: ConstitutionalReformId | null;
  reformInProgress: ConstitutionalReformId | null;
  reformRemainingSec: number;
  reformTotalSec: number;
  referendumCooldownSec: number;
  broadcastSurgeCooldown: number;
  activeDilemma: ActiveDilemma | null;
  activeScandal: ActiveScandal | null;
  activeDebate: ActiveTownHall | null;
  speechCooldowns: { s1: number; s2: number };
  rallyBoostCooldown: number;
  trustMap: Record<string, number>; // -100..100 toward other factions
  tradeCooldownMap: Record<string, number>;
  provincesHeld: number;
  seats: number;
  defeated: boolean;
  buffs: {
    buildSpeedUntil: number;
    moveSpeedUntil: number;
    defenseUntil: number;
    convertSpeedUntil: number;
  };
  stats: {
    speechesDelivered: number;
    provincesCaptured: number;
    votersPersuaded: number;
    policiesEnacted: number;
    scandalsContained: number;
    debatesWon: number;
  };
}

export interface ProvinceState {
  id: ProvinceId;
  name: string;
  capital: string;
  belt: BeltType;
  x: number;
  z: number;
  bonusType: ProvinceBonusType;
  bonusLabel: string;
  seatsValue: number;
  ownerFactionId: string | null;
  loyalty: number;
  sentiment: number;
  turnout: number;
  moodLabel: 'Energized' | 'Loyal' | 'Swinging' | 'Skeptical' | 'Discontent';
  capturingFactionId: string | null;
  contested: boolean;
  stunUntil: number;
  stormEffect: 'none' | 'blizzard' | 'flash_flood';
  sheltered: boolean;
  garrisonSupplies: number;
  supplyStatus: 'full' | 'low' | 'cut';
}

export interface ResourceNode {
  id: string;
  type: ResourceType;
  x: number;
  z: number;
  remaining: number;
  maxAmount: number;
  label: string;
}

export interface TrainQueueItem {
  unitType: UnitType;
  remainingSec: number;
  totalSec: number;
}

export interface BuildingState {
  id: string;
  factionId: string;
  type: BuildingType;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  progress: number;
  rallyX: number;
  rallyZ: number;
  trainQueue: TrainQueueItem[];
  upgradeInProgress: UpgradeId | null;
  upgradeRemainingSec: number;
  upgradeTotalSec: number;
  tier: 1 | 2 | 3;
  tierUpgradeInProgress: boolean;
  tierUpgradeRemainingSec: number;
  tierUpgradeTotalSec: number;
  reconYaw: number;
}

export interface TrenchLink {
  id: string;
  factionId: string;
  buildingAId: string;
  buildingBId: string;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  tier: 1 | 2 | 3;
}

export interface UnitStateObj {
  id: string;
  factionId: string;
  type: UnitType;
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  state: UnitStateMode;
  morale: number;
  maxMorale: number;
  targetX: number | null;
  targetZ: number | null;
  targetId: string | null;
  carryType: ResourceType | null;
  carryAmount: number;
  attackCooldown: number;
  stunUntil: number;
  buffUntil: number;
  lastActionTick: number;
  weatherHalted: boolean;
  sheltered: boolean;
  suppression: number;
  inCover: boolean;
  highGround: boolean;
  nearWatchPost: boolean;
  escortConvoyId: string | null;
  spottedByFactionIds: string[];
  inTrenchNetwork: boolean;
  trenchArcTier: 0 | 1 | 2 | 3;
  trenchVolleyCount: number;
  fireArcYaw: number;
}

export interface WeatherForecast {
  type: 'blizzard' | 'flash_flood';
  targetProvinceIds: ProvinceId[];
  etaSec: number;
  totalSec: number;
}

export interface ActiveReferendum {
  id: string;
  sponsorFactionId: string;
  reformId: ConstitutionalReformId;
  remainingSec: number;
  totalSec: number;
  threshold: number;
  votes: Record<string, 'yes' | 'no' | 'undecided'>; // keyed by ProvinceId
  lobbiedBy: Record<string, string>; // ProvinceId -> factionId that last lobbied it
}

export interface SupplyConvoy {
  id: string;
  factionId: string;
  fromBuildingId: string;
  targetProvinceId: ProvinceId;
  x: number;
  z: number;
  yaw: number;
  progress: number;
  speed: number;
  cargoType: ResourceType;
  cargoAmount: number;
  stalled: boolean;
  sheltered: boolean;
  inBlizzard: boolean;
  brokenDown: boolean;
  breakdownRemainingSec: number;
  breakdownCheckAccum: number;
  intercepted: boolean;
  escortCount: number;
  escortBonus: number;
}

export type FxEventType =
  | 'megaphone'
  | 'suppressive_volley'
  | 'speech'
  | 'capture'
  | 'build_complete'
  | 'fortify_complete'
  | 'upgrade_complete'
  | 'policy_complete'
  | 'broadcast_wave'
  | 'reform_ratified'
  | 'referendum_vote'
  | 'referendum_failed'
  | 'storm_warning'
  | 'convoy_delivered'
  | 'convoy_breakdown'
  | 'convoy_repaired'
  | 'headline'
  | 'ping';

export interface FxEvent {
  id: number;
  type: FxEventType;
  x: number;
  z: number;
  targetX?: number;
  targetZ?: number;
  colorHex: string;
  factionId: string;
  radius?: number;
  text?: string;
  createdAtSec: number;
}

export interface HeadlineEntry {
  id: number;
  category: HeadlineCategory;
  text: string;
  colorHex: string;
  atSec: number;
}

export interface MatchSnapshot {
  matchId: string;
  mode: GameMode;
  missionId?: number;
  missionTitle?: string;
  missionObjective?: string;
  phase: 'lobby' | 'active' | 'ended';
  tick: number;
  elapsedSec: number;
  dayTimePhase: number;
  weather: WeatherType;
  weatherRemainingSec: number;
  weatherForecast: WeatherForecast | null;
  activeStormProvinceIds: ProvinceId[];
  victoryTarget: number;
  majorityHoldSec: number;
  majorityHoldRequired: number;
  majorityFactionId: string | null;
  winnerFactionId: string | null;
  winnerCoalitionIds?: string[];
  nextEntityId: number;
  nextFxId: number;
  factions: FactionState[];
  provinces: ProvinceState[];
  nodes: ResourceNode[];
  buildings: BuildingState[];
  trenchLinks: TrenchLink[];
  units: UnitStateObj[];
  convoys: SupplyConvoy[];
  activeReferendum: ActiveReferendum | null;
  treaties: TreatyRecord[];
  proposals: DiplomaticProposal[];
  events: FxEvent[];
  headlines: HeadlineEntry[];
}

export type CommandPayload =
  | {
      kind: 'order';
      factionId: string;
      unitIds: string[];
      action: 'move' | 'gather' | 'build' | 'debate' | 'escort';
      x: number;
      z: number;
      targetId?: string;
    }
  | {
      kind: 'fortify';
      factionId: string;
      buildingId: string;
    }
  | {
      kind: 'build';
      factionId: string;
      buildingType: BuildingType;
      x: number;
      z: number;
      builderIds: string[];
    }
  | {
      kind: 'train';
      factionId: string;
      buildingId: string;
      unitType: UnitType;
    }
  | {
      kind: 'upgrade';
      factionId: string;
      buildingId: string;
      upgradeId: UpgradeId;
    }
  | {
      kind: 'policy';
      factionId: string;
      policyId: PolicyId;
    }
  | {
      kind: 'constitutional_reform';
      factionId: string;
      reformId: ConstitutionalReformId;
    }
  | {
      kind: 'referendum_lobby';
      factionId: string;
      provinceId: ProvinceId;
      stance: 'yes' | 'no';
    }
  | {
      kind: 'convoy_repair';
      factionId: string;
      convoyId: string;
    }
  | {
      kind: 'broadcast_surge';
      factionId: string;
    }
  | {
      kind: 'rally_boost';
      factionId: string;
      provinceId: ProvinceId;
    }
  | {
      kind: 'dilemma';
      factionId: string;
      dilemmaId: string;
      choice: 'a' | 'b';
    }
  | {
      kind: 'scandal';
      factionId: string;
      scandalId: string;
      choice: 'funds' | 'apology' | 'deflect';
    }
  | {
      kind: 'debate_answer';
      factionId: string;
      debateId: string;
      choiceStyle: DebateChoiceStyle;
    }
  | {
      kind: 'diplomacy_propose';
      factionId: string;
      targetFactionId: string;
      treatyType: TreatyType;
    }
  | {
      kind: 'diplomacy_respond';
      factionId: string;
      proposalId: string;
      accept: boolean;
    }
  | {
      kind: 'diplomacy_break';
      factionId: string;
      treatyId: string;
    }
  | {
      kind: 'diplomacy_trade';
      factionId: string;
      targetFactionId: string;
      direction: 'funds_to_goodwill' | 'goodwill_to_funds';
    }
  | {
      kind: 'speech';
      factionId: string;
      slot: 's1' | 's2';
      x?: number;
      z?: number;
    }
  | {
      kind: 'rally';
      factionId: string;
      buildingId: string;
      x: number;
      z: number;
    }
  | {
      kind: 'ping';
      factionId: string;
      x: number;
      z: number;
    };

export interface RoomPlayer {
  playerId: string;
  name: string;
  archetypeId: ArchetypeId;
  colorIndex: number;
  flagDesign?: FlagDesign;
  ready: boolean;
  isHost: boolean;
  isBot: boolean;
  connected: boolean;
}

export interface RoomState {
  code: string;
  hostPlayerId: string;
  phase: 'lobby' | 'active' | 'ended';
  players: RoomPlayer[];
  maxPlayers: number;
  victoryTarget: number;
  match?: MatchSnapshot;
}

export interface CampaignMission {
  id: number;
  title: string;
  subtitle: string;
  provinceFocus: string;
  objective: string;
  victoryTarget: number;
  playerStart: { x: number; z: number; archetypeId: ArchetypeId };
  rivals: Array<{
    name: string;
    archetypeId: ArchetypeId;
    difficulty: Difficulty;
    x: number;
    z: number;
    initialProvince?: ProvinceId;
  }>;
  preOwnedProvince?: ProvinceId;
  startingResources: ResourceBag;
  allowedProvinces?: ProvinceId[];
}
