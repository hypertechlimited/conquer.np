import type {
  ArchetypeId,
  BuildingType,
  CampaignMission,
  ConstitutionalReformId,
  EmblemShape,
  PolicyBranch,
  PolicyId,
  ProvinceBonusType,
  ProvinceId,
  ResourceBag,
  UnitType,
  UpgradeId,
  WeatherType,
} from './types';

export interface ArchetypeDef {
  id: ArchetypeId;
  title: string;
  subtitle: string;
  partyDefault: string;
  trait: string;
  speech1: {
    name: string;
    costGoodwill: number;
    cooldownSec: number;
    desc: string;
    headline: string;
  };
  speech2: {
    name: string;
    costGoodwill: number;
    cooldownSec: number;
    desc: string;
    headline: string;
  };
}

export const ARCHETYPES: Record<ArchetypeId, ArchetypeDef> = {
  builder: {
    id: 'builder',
    title: 'The Bridge Builder',
    subtitle: 'Infrastructure Technocrat',
    partyDefault: 'Civic Works Front',
    trait: 'Faster construction & sturdier structures',
    speech1: {
      name: 'Grand Masterplan',
      costGoodwill: 35,
      cooldownSec: 28,
      desc: 'Doubles build speed & heals structures for 10s',
      headline: 'Blueprints unveiled! Promises 4-lane skyline highway by Tuesday.',
    },
    speech2: {
      name: 'Monorail Promise',
      costGoodwill: 45,
      cooldownSec: 36,
      desc: 'Huge speed boost to all friendly units for 10s',
      headline: 'Scale model monorail spotted rolling toward the town square!',
    },
  },
  organizer: {
    id: 'organizer',
    title: 'The Hill Organizer',
    subtitle: 'Grassroots Coalitionist',
    partyDefault: 'Chautari Alliance',
    trait: 'Higher morale aura & stubborn hub defense',
    speech1: {
      name: 'Chautari Listening Tour',
      costGoodwill: 30,
      cooldownSec: 26,
      desc: 'Restores morale to nearby allies & lifts stuns',
      headline: 'Under the banyan tree, endless tea settles a fiery debate.',
    },
    speech2: {
      name: 'Unity March',
      costGoodwill: 45,
      cooldownSec: 34,
      desc: 'Shields all units with +40% composure for 10s',
      headline: 'Drum squads lock arms in a synchronized hilltop procession!',
    },
  },
  reformer: {
    id: 'reformer',
    title: 'The Terai Reformer',
    subtitle: 'Agri-Trade Mobilizer',
    partyDefault: 'Harvest Charter Party',
    trait: 'Rapid gathering & faster voter conversion',
    speech1: {
      name: 'Harvest Charter',
      costGoodwill: 35,
      cooldownSec: 28,
      desc: 'Doubles hub capture speed for 10s',
      headline: 'Fresh manifestos fly like kites across the plains!',
    },
    speech2: {
      name: 'Bazaar Boom',
      costGoodwill: 25,
      cooldownSec: 32,
      desc: 'Instant +90 Funds & +60 Materials per held province',
      headline: 'Local markets erupt in applause as trade stalls expand.',
    },
  },
  disruptor: {
    id: 'disruptor',
    title: 'The Youth Disruptor',
    subtitle: 'Media & Debate Strategist',
    partyDefault: 'Open Ballot Collective',
    trait: 'Fast flanking units & high megaphone punch',
    speech1: {
      name: 'Viral Livestream',
      costGoodwill: 40,
      cooldownSec: 30,
      desc: 'Targets area: stuns rival debaters & rallies voters',
      headline: 'A catchy 15-second clip hijacks every loudspeaker in town!',
    },
    speech2: {
      name: 'Fact-Check Volley',
      costGoodwill: 40,
      cooldownSec: 32,
      desc: 'Shatters rival morale in wide radius around hero',
      headline: 'Giant infographic boards drop mid-rally to gasps from the crowd.',
    },
  },
};

export const ARCHETYPE_LIST: ArchetypeId[] = ['builder', 'organizer', 'reformer', 'disruptor'];

export const FACTION_PALETTE: Array<{ name: string; hex: string; emblem: EmblemShape }> = [
  { name: 'Crimson Marigold', hex: '#d14b34', emblem: 'sun' },
  { name: 'Royal Indigo', hex: '#3c6ec4', emblem: 'diamond' },
  { name: 'Saffron Amber', hex: '#d99527', emblem: 'mountain' },
  { name: 'Jade Teal', hex: '#2a9d7f', emblem: 'lotus' },
];

export interface ProvinceBlueprint {
  id: ProvinceId;
  name: string;
  capital: string;
  belt: 'himal' | 'pahad' | 'terai';
  x: number;
  z: number;
  bonusType: ProvinceBonusType;
  bonusLabel: string;
  seatsValue: number;
}

export const PROVINCE_BLUEPRINTS: ProvinceBlueprint[] = [
  {
    id: 'sudurpashchim',
    name: 'Sudurpashchim',
    capital: 'Godawari',
    belt: 'pahad',
    x: -42,
    z: 7,
    bonusType: 'materials',
    bonusLabel: '+25% Materials',
    seatsValue: 55,
  },
  {
    id: 'karnali',
    name: 'Karnali',
    capital: 'Birendranagar',
    belt: 'himal',
    x: -29,
    z: -13,
    bonusType: 'defense',
    bonusLabel: '+20% Composure',
    seatsValue: 40,
  },
  {
    id: 'lumbini',
    name: 'Lumbini',
    capital: 'Deukhuri',
    belt: 'terai',
    x: -17,
    z: 19,
    bonusType: 'morale',
    bonusLabel: '+30% Morale Recovery',
    seatsValue: 70,
  },
  {
    id: 'gandaki',
    name: 'Gandaki',
    capital: 'Pokhara',
    belt: 'pahad',
    x: -7,
    z: -5,
    bonusType: 'speed',
    bonusLabel: '+20% March Speed',
    seatsValue: 55,
  },
  {
    id: 'bagmati',
    name: 'Bagmati',
    capital: 'Kathmandu',
    belt: 'pahad',
    x: 12,
    z: -1,
    bonusType: 'funds',
    bonusLabel: '+30% Funds Income',
    seatsValue: 85,
  },
  {
    id: 'madhesh',
    name: 'Madhesh',
    capital: 'Janakpur',
    belt: 'terai',
    x: 19,
    z: 21,
    bonusType: 'seats',
    bonusLabel: 'High Voter Density',
    seatsValue: 95,
  },
  {
    id: 'koshi',
    name: 'Koshi',
    capital: 'Biratnagar',
    belt: 'terai',
    x: 41,
    z: 9,
    bonusType: 'goodwill',
    bonusLabel: '+25% Goodwill Flow',
    seatsValue: 75,
  },
];

export interface BuildingDef {
  type: BuildingType;
  label: string;
  shortDesc: string;
  cost: ResourceBag;
  maxHp: number;
  buildSec: number;
  supplyBonus: number;
  radius: number;
  trains: UnitType[];
  upgrades: UpgradeId[];
  hotkey: string;
  requiresPolicy?: PolicyId;
}

export const BUILDING_DEFS: Record<BuildingType, BuildingDef> = {
  hq: {
    type: 'hq',
    label: 'Campaign HQ',
    shortDesc: 'Drop-off hub · Trains Volunteers & Hero',
    cost: { funds: 400, materials: 250, goodwill: 0 },
    maxHp: 520,
    buildSec: 18,
    supplyBonus: 12,
    radius: 3.1,
    trains: ['volunteer', 'hero'],
    upgrades: ['grassroots_network'],
    hotkey: '',
  },
  rally_stage: {
    type: 'rally_stage',
    label: 'Rally Stage',
    shortDesc: 'Trains Orators, Musicians & Banner Squads',
    cost: { funds: 95, materials: 85, goodwill: 0 },
    maxHp: 240,
    buildSec: 8,
    supplyBonus: 2,
    radius: 2.3,
    trains: ['orator', 'musician', 'banner'],
    upgrades: ['loudspeakers'],
    hotkey: '1',
  },
  tea_stall: {
    type: 'tea_stall',
    label: 'Tea Stall',
    shortDesc: '+8 Supply · Heals nearby morale & drop-off',
    cost: { funds: 55, materials: 45, goodwill: 0 },
    maxHp: 170,
    buildSec: 5,
    supplyBonus: 8,
    radius: 1.9,
    trains: [],
    upgrades: ['chai_supply'],
    hotkey: '2',
  },
  print_press: {
    type: 'print_press',
    label: 'Print Press',
    shortDesc: 'Trains Campaign Jeeps · Speech upgrades',
    cost: { funds: 120, materials: 100, goodwill: 20 },
    maxHp: 220,
    buildSec: 9,
    supplyBonus: 0,
    radius: 2.2,
    trains: ['jeep'],
    upgrades: ['printed_manifestos'],
    hotkey: '3',
  },
  broadcast_tower: {
    type: 'broadcast_tower',
    label: 'Broadcast Tower',
    shortDesc: 'Projects loud slogans at rival units',
    cost: { funds: 110, materials: 120, goodwill: 30 },
    maxHp: 280,
    buildSec: 10,
    supplyBonus: 0,
    radius: 1.7,
    trains: [],
    upgrades: [],
    hotkey: '4',
  },
  barricade: {
    type: 'barricade',
    label: 'Roadside Gate',
    shortDesc: 'Tough wooden arch slowing rival convoys',
    cost: { funds: 25, materials: 50, goodwill: 0 },
    maxHp: 340,
    buildSec: 4,
    supplyBonus: 0,
    radius: 1.6,
    trains: [],
    upgrades: [],
    hotkey: '5',
  },
  storm_shelter: {
    type: 'storm_shelter',
    label: 'Storm Shelter',
    shortDesc: 'Heated refuge · Blocks blizzard & flood halts + heals morale',
    cost: { funds: 75, materials: 95, goodwill: 15 },
    maxHp: 360,
    buildSec: 6.5,
    supplyBonus: 2,
    radius: 2.1,
    trains: [],
    upgrades: [],
    hotkey: '6',
  },
  tv_studio: {
    type: 'tv_studio',
    label: 'Radio & TV Studio',
    shortDesc: 'Unlocks nationwide Influence-funded voter turnout broadcast',
    cost: { funds: 180, materials: 145, goodwill: 60 },
    maxHp: 340,
    buildSec: 12,
    supplyBonus: 0,
    radius: 2.6,
    trains: [],
    upgrades: [],
    hotkey: '7',
    requiresPolicy: 'national_broadcast_studio',
  },
  sandbag_ring: {
    type: 'sandbag_ring',
    label: 'Sandbag Foxhole',
    shortDesc: 'Entrenched rally cover · -45% incoming drain & slow suppression',
    cost: { funds: 45, materials: 65, goodwill: 0 },
    maxHp: 380,
    buildSec: 5.5,
    supplyBonus: 0,
    radius: 1.9,
    trains: [],
    upgrades: [],
    hotkey: '8',
  },
  watch_post: {
    type: 'watch_post',
    label: 'Signal Watchpost',
    shortDesc: 'Intel tower · +15% unit range, clears pin & boosts Broadcast Towers',
    cost: { funds: 80, materials: 85, goodwill: 20 },
    maxHp: 260,
    buildSec: 7.5,
    supplyBonus: 0,
    radius: 1.7,
    trains: [],
    upgrades: [],
    hotkey: '9',
  },
};

export const STORM_SHELTER_RADIUS = 13.5;
export const SANDBAG_COVER_RADIUS = 5.6;
export const WATCH_POST_INTEL_RADIUS = 20.0;
export const WATCH_POST_TOWER_LINK_RADIUS = 24.0;
export const WATCH_POST_RECON_RANGE = 26.0;
export const WATCH_POST_RECON_CONE_HALF_ANGLE = Math.PI / 5;
export const UNIT_VISION_RANGE = 15.5;
export const TRENCH_LINK_MAX_DIST = 14.5;
export const TRENCH_LINK_COVER_HALF_WIDTH = 2.6;
export const TRENCH_FIRE_ARC_HALF_ANGLE = Math.PI / 3;
export const TRENCH_FIRE_ARC_BONUS_MULT = 1.32;
export const TRENCH_SUPPRESSIVE_VOLLEY_MIN_UNITS = 2;
export const TRENCH_VOLLEY_COOLDOWN_MULT = 0.72;
export const TRENCH_VOLLEY_SUPPRESSION_BONUS = 10;
export const BRIDGE_SECURITY_RADIUS = 11.5;
export const COVER_MORALE_MITIGATION = 0.55;
export const HIGH_GROUND_ELEV_DELTA = 0.75;
export const BROADCAST_SURGE_COST_INFLUENCE = 65;
export const BROADCAST_SURGE_COOLDOWN_SEC = 32;
export const DAY_CYCLE_DURATION_SEC = 140;

export const BUNKER_TIER_COSTS: Record<2 | 3, ResourceBag> = {
  2: { funds: 55, materials: 75, goodwill: 15 },
  3: { funds: 110, materials: 145, goodwill: 35 },
};

export const BUNKER_TIER_BUILD_SEC: Record<2 | 3, number> = {
  2: 7,
  3: 11,
};

export const BUNKER_TIER_HP_MULT: Record<1 | 2 | 3, number> = {
  1: 1.0,
  2: 1.55,
  3: 2.35,
};

export const BUNKER_TIER_COVER_MULT: Record<1 | 2 | 3, number> = {
  1: 0.55,
  2: 0.42,
  3: 0.3,
};

export const BUILDABLE_TYPES: BuildingType[] = [
  'rally_stage',
  'tea_stall',
  'print_press',
  'broadcast_tower',
  'barricade',
  'storm_shelter',
  'tv_studio',
  'sandbag_ring',
  'watch_post',
];

export interface UnitDef {
  type: UnitType;
  label: string;
  role: string;
  cost: ResourceBag;
  supply: number;
  trainSec: number;
  maxMorale: number;
  speed: number;
  range: number;
  persuasion: number;
  cooldown: number;
  capturePower: number;
  carryCap: number;
}

export const UNIT_DEFS: Record<UnitType, UnitDef> = {
  volunteer: {
    type: 'volunteer',
    label: 'Volunteer',
    role: 'Gathers Funds, Materials & Goodwill · Builds',
    cost: { funds: 40, materials: 0, goodwill: 15 },
    supply: 1,
    trainSec: 4.5,
    maxMorale: 55,
    speed: 6.2,
    range: 3.5,
    persuasion: 4,
    cooldown: 1.2,
    capturePower: 0.7,
    carryCap: 20,
  },
  orator: {
    type: 'orator',
    label: 'Megaphone Orator',
    role: 'Long-range acoustic debater',
    cost: { funds: 65, materials: 20, goodwill: 20 },
    supply: 1,
    trainSec: 5.5,
    maxMorale: 75,
    speed: 5.8,
    range: 9.2,
    persuasion: 14,
    cooldown: 1.15,
    capturePower: 1.35,
    carryCap: 0,
  },
  musician: {
    type: 'musician',
    label: 'Madal Squad',
    role: 'Morale drum aura healer & supporter',
    cost: { funds: 55, materials: 15, goodwill: 30 },
    supply: 1,
    trainSec: 5.0,
    maxMorale: 85,
    speed: 6.0,
    range: 7.0,
    persuasion: 7,
    cooldown: 1.3,
    capturePower: 1.2,
    carryCap: 0,
  },
  banner: {
    type: 'banner',
    label: 'Banner Brigade',
    role: 'High-composure frontline crowd shield',
    cost: { funds: 55, materials: 45, goodwill: 15 },
    supply: 1,
    trainSec: 5.5,
    maxMorale: 140,
    speed: 5.2,
    range: 4.2,
    persuasion: 11,
    cooldown: 1.0,
    capturePower: 1.6,
    carryCap: 0,
  },
  jeep: {
    type: 'jeep',
    label: 'Campaign Jeep',
    role: 'Fast flanker with roof speaker rack',
    cost: { funds: 115, materials: 65, goodwill: 25 },
    supply: 2,
    trainSec: 7.5,
    maxMorale: 150,
    speed: 9.4,
    range: 8.4,
    persuasion: 18,
    cooldown: 1.25,
    capturePower: 2.2,
    carryCap: 0,
  },
  hero: {
    type: 'hero',
    label: 'Party Leader',
    role: 'Anchor for signature speeches & hub capture',
    cost: { funds: 140, materials: 0, goodwill: 80 },
    supply: 2,
    trainSec: 9.0,
    maxMorale: 220,
    speed: 6.6,
    range: 9.8,
    persuasion: 22,
    cooldown: 1.05,
    capturePower: 3.0,
    carryCap: 0,
  },
};

export interface UpgradeDef {
  id: UpgradeId;
  label: string;
  desc: string;
  cost: ResourceBag;
  researchSec: number;
}

export const UPGRADE_DEFS: Record<UpgradeId, UpgradeDef> = {
  loudspeakers: {
    id: 'loudspeakers',
    label: 'Twin Horn Speakers',
    desc: '+25% megaphone persuasion & +1.5 range',
    cost: { funds: 110, materials: 60, goodwill: 40 },
    researchSec: 12,
  },
  printed_manifestos: {
    id: 'printed_manifestos',
    label: 'Glossy Manifestos',
    desc: '+30% province hub capture speed',
    cost: { funds: 120, materials: 80, goodwill: 45 },
    researchSec: 12,
  },
  grassroots_network: {
    id: 'grassroots_network',
    label: 'Ward Volunteers',
    desc: '+25% gathering speed & carry cap',
    cost: { funds: 100, materials: 50, goodwill: 35 },
    researchSec: 10,
  },
  chai_supply: {
    id: 'chai_supply',
    label: 'Spiced Masala Chai',
    desc: '+20% max morale & faster Tea Stall healing',
    cost: { funds: 90, materials: 40, goodwill: 60 },
    researchSec: 10,
  },
};

export const CAMPAIGN_MISSIONS: CampaignMission[] = [
  {
    id: 1,
    title: 'Mission 1 · Valley Opening',
    subtitle: 'Central Hills Contest',
    provinceFocus: 'Bagmati & Gandaki',
    objective: 'Hold 2 Province Hubs for 20 seconds to establish momentum.',
    victoryTarget: 2,
    playerStart: { x: -4, z: 24, archetypeId: 'organizer' },
    rivals: [
      {
        name: 'Metro Works AI',
        archetypeId: 'builder',
        difficulty: 'calm',
        x: 45,
        z: -12,
        initialProvince: 'koshi',
      },
    ],
    startingResources: { funds: 280, materials: 210, goodwill: 140 },
  },
  {
    id: 2,
    title: 'Mission 2 · Monsoon Crossroads',
    subtitle: 'Terai Plains Showdown',
    provinceFocus: 'Lumbini, Madhesh & Koshi',
    objective: 'Hold 3 Province Hubs against two rival coalitions.',
    victoryTarget: 3,
    playerStart: { x: -46, z: 22, archetypeId: 'reformer' },
    rivals: [
      {
        name: 'Open Ballot AI',
        archetypeId: 'disruptor',
        difficulty: 'standard',
        x: 45,
        z: -12,
        initialProvince: 'koshi',
      },
      {
        name: 'Chautari AI',
        archetypeId: 'organizer',
        difficulty: 'calm',
        x: 38,
        z: 23,
        initialProvince: 'madhesh',
      },
    ],
    startingResources: { funds: 310, materials: 230, goodwill: 160 },
  },
  {
    id: 3,
    title: 'Mission 3 · Federal Majority',
    subtitle: 'All 7 Provinces Finale',
    provinceFocus: 'Himal, Pahad & Terai',
    objective: 'Command a supermajority by holding 5 of 7 Provinces simultaneously.',
    victoryTarget: 5,
    playerStart: { x: -46, z: 22, archetypeId: 'builder' },
    rivals: [
      {
        name: 'Harvest Charter AI',
        archetypeId: 'reformer',
        difficulty: 'standard',
        x: 45,
        z: -12,
        initialProvince: 'koshi',
      },
      {
        name: 'Open Ballot AI',
        archetypeId: 'disruptor',
        difficulty: 'standard',
        x: 38,
        z: 23,
        initialProvince: 'madhesh',
      },
      {
        name: 'Chautari AI',
        archetypeId: 'organizer',
        difficulty: 'calm',
        x: -4,
        z: 24,
        initialProvince: 'lumbini',
      },
    ],
    preOwnedProvince: 'sudurpashchim',
    startingResources: { funds: 360, materials: 260, goodwill: 190 },
  },
];

export const RIVAL_BOT_NAMES = [
  'Bazar Coalition',
  'Ridge Forum',
  'Bridge Alliance',
  'Kite Movement',
  'Tea House Guild',
];

export const SATIRICAL_EVENTS = [
  'A rival promised Wi-Fi on Everest; voters raise eyebrows.',
  'Free samosa stall draws an unexpected cross-party crowd!',
  'Monsoon drizzle silences one microphone — drums carry on.',
  'Local bus driver plays both party jingles back-to-back.',
  'Giant marigold garland accidentally steals the spotlight.',
];

export interface PolicyDef {
  id: PolicyId;
  branch: PolicyBranch;
  tier: 1 | 2 | 3 | 4;
  label: string;
  shortEffect: string;
  cost: ResourceBag;
  researchSec: number;
  requires?: PolicyId;
}

export const POLICY_BRANCHES: Array<{
  id: PolicyBranch;
  title: string;
  subtitle: string;
  accentHex: string;
}> = [
  {
    id: 'agrarian',
    title: 'Agrarian & Co-op',
    subtitle: 'Rural economy & supply power',
    accentHex: '#7ce0a8',
  },
  {
    id: 'digital',
    title: 'Digital Governance',
    subtitle: 'Media reach & rapid reforms',
    accentHex: '#6cb8ff',
  },
  {
    id: 'civic',
    title: 'Grassroots Civic',
    subtitle: 'Crowd morale & resilience',
    accentHex: '#f4c84d',
  },
];

export const POLICY_DEFS: Record<PolicyId, PolicyDef> = {
  agrarian_subsidies: {
    id: 'agrarian_subsidies',
    branch: 'agrarian',
    tier: 1,
    label: 'Agrarian Subsidies',
    shortEffect: '+25% Goodwill flow & stronger Tea Stall recovery',
    cost: { funds: 120, materials: 40, goodwill: 40 },
    researchSec: 12,
  },
  mountain_irrigation: {
    id: 'mountain_irrigation',
    branch: 'agrarian',
    tier: 2,
    label: 'Mountain Irrigation',
    shortEffect: '+25% Funds & Materials income across all provinces',
    cost: { funds: 185, materials: 100, goodwill: 75 },
    researchSec: 16,
    requires: 'agrarian_subsidies',
  },
  self_reliant_valley: {
    id: 'self_reliant_valley',
    branch: 'agrarian',
    tier: 3,
    label: 'Self-Reliant Valley',
    shortEffect: '+12 Supply Cap & +20 voter seats per held province',
    cost: { funds: 270, materials: 165, goodwill: 120 },
    researchSec: 20,
    requires: 'mountain_irrigation',
  },
  digital_governance: {
    id: 'digital_governance',
    branch: 'digital',
    tier: 1,
    label: 'Digital Governance',
    shortEffect: '25% faster construction, training & policy reforms',
    cost: { funds: 135, materials: 55, goodwill: 45 },
    researchSec: 12,
  },
  fm_radio_network: {
    id: 'fm_radio_network',
    branch: 'digital',
    tier: 2,
    label: 'FM Radio Network',
    shortEffect: '+25% megaphone range & +20% persuasion power',
    cost: { funds: 195, materials: 95, goodwill: 85 },
    researchSec: 16,
    requires: 'digital_governance',
  },
  civic_livestream: {
    id: 'civic_livestream',
    branch: 'digital',
    tier: 3,
    label: 'Civic Livestream Grid',
    shortEffect: '30% shorter speech cooldowns & +15% hub swing rate',
    cost: { funds: 280, materials: 130, goodwill: 140 },
    researchSec: 20,
    requires: 'fm_radio_network',
  },
  national_broadcast_studio: {
    id: 'national_broadcast_studio',
    branch: 'digital',
    tier: 4,
    label: 'Radio & TV Studio Charter',
    shortEffect: 'Unlocks building the nationwide Radio & TV Broadcast Studio',
    cost: { funds: 170, materials: 110, goodwill: 75 },
    researchSec: 14,
    requires: 'fm_radio_network',
  },
  ward_youth_corps: {
    id: 'ward_youth_corps',
    branch: 'civic',
    tier: 1,
    label: 'Ward Youth Corps',
    shortEffect: '+20% unit march speed & faster hub capture',
    cost: { funds: 110, materials: 50, goodwill: 55 },
    researchSec: 12,
  },
  chautari_mediation: {
    id: 'chautari_mediation',
    branch: 'civic',
    tier: 2,
    label: 'Chautari Mediation',
    shortEffect: '+25% crowd composure & faster morale recovery',
    cost: { funds: 175, materials: 85, goodwill: 95 },
    researchSec: 16,
    requires: 'ward_youth_corps',
  },
  federal_compact: {
    id: 'federal_compact',
    branch: 'civic',
    tier: 3,
    label: 'Federal Compact',
    shortEffect: 'Monsoon immunity & steady +sentiment on held provinces',
    cost: { funds: 260, materials: 140, goodwill: 135 },
    researchSec: 20,
    requires: 'chautari_mediation',
  },
};

export const POLICY_LIST: PolicyId[] = [
  'agrarian_subsidies',
  'mountain_irrigation',
  'self_reliant_valley',
  'digital_governance',
  'fm_radio_network',
  'civic_livestream',
  'national_broadcast_studio',
  'ward_youth_corps',
  'chautari_mediation',
  'federal_compact',
];

export interface ConstitutionalReformDef {
  id: ConstitutionalReformId;
  label: string;
  subtitle: string;
  bonusText: string;
  tradeoffText: string;
  cost: ResourceBag;
  researchSec: number;
  accentHex: string;
}

export const CONSTITUTIONAL_REFORM_DEFS: Record<ConstitutionalReformId, ConstitutionalReformDef> = {
  federal_restructuring: {
    id: 'federal_restructuring',
    label: 'Federal Restructuring Act',
    subtitle: 'Devolution & Provincial Autonomy',
    bonusText: '+30% province income, +25% faster loyalty hold & 30% cheaper Storm Shelters / Studios',
    tradeoffText: 'Centralized HQ & unit training take 15% longer',
    cost: { funds: 220, materials: 150, goodwill: 110 },
    researchSec: 18,
    accentHex: '#7ce0a8',
  },
  proportional_rep: {
    id: 'proportional_rep',
    label: 'Proportional Representation',
    subtitle: 'PR Threshold Electoral Charter',
    bonusText: '+35% voter seats per held province & +30% turnout gain from broadcasts and rallies',
    tradeoffText: 'Raw hub capture speed drops 15% — win with turnout & media',
    cost: { funds: 240, materials: 120, goodwill: 130 },
    researchSec: 18,
    accentHex: '#6cb8ff',
  },
  executive_mandate: {
    id: 'executive_mandate',
    label: 'Executive Presidential Mandate',
    subtitle: 'Centralized Rapid Mobilization',
    bonusText: '+22% megaphone power, +20% march & convoy speed, 20% shorter speech cooldowns',
    tradeoffText: 'National Broadcasts cost +25% Influence (GW) & scandals hit harder',
    cost: { funds: 260, materials: 140, goodwill: 125 },
    researchSec: 18,
    accentHex: '#f4c84d',
  },
};

export const CONSTITUTIONAL_REFORM_LIST: ConstitutionalReformId[] = [
  'federal_restructuring',
  'proportional_rep',
  'executive_mandate',
];

export const REFERENDUM_DURATION_SEC = 32;
export const REFERENDUM_COOLDOWN_SEC = 18;
export const REFERENDUM_LOBBY_COST: ResourceBag = {
  funds: 45,
  materials: 0,
  goodwill: 25,
};

export const CONVOY_BLIZZARD_BREAKDOWN_CHANCE_PER_SEC = 0.14;
export const CONVOY_AUTO_REPAIR_SEC = 20;
export const CONVOY_SHELTER_REPAIR_SEC = 7;
export const CONVOY_REPAIR_COST: ResourceBag = {
  funds: 20,
  materials: 25,
  goodwill: 0,
};

export const WEATHER_INFO: Record<WeatherType, { label: string; effect: string; colorHex: string }> = {
  clear: {
    label: 'Alpine Clear',
    effect: 'Optimal road speed & acoustic clarity',
    colorHex: '#f4c84d',
  },
  monsoon: {
    label: 'Monsoon Squall',
    effect: '-22% unit speed & -20% megaphone range',
    colorHex: '#6cb8ff',
  },
  heatwave: {
    label: 'Terai Heatwave',
    effect: '+25% morale drain during debates · Use Tea Stalls',
    colorHex: '#e87a4a',
  },
  blizzard: {
    label: 'Himalayan Blizzard',
    effect: 'Halts unsheltered marches & -55% debate power across high ridges',
    colorHex: '#a8d8ff',
  },
  flash_flood: {
    label: 'Glacial Flash Flood',
    effect: 'Halts valley crossings & -50% debate power in northern basins',
    colorHex: '#4ea8de',
  },
};

export interface DilemmaDef {
  key: string;
  title: string;
  prompt: string;
  choiceA: { label: string; effectText: string };
  choiceB: { label: string; effectText: string };
}

export const DILEMMA_EVENTS: DilemmaDef[] = [
  {
    key: 'landslide_road',
    title: 'Highway Landslide',
    prompt: 'Heavy rain blocked a key ridge pass. How does your campaign respond?',
    choiceA: { label: 'Hire Excavators', effectText: '-85 Funds · +18 Sentiment everywhere' },
    choiceB: { label: 'Volunteer Clearing', effectText: '+60 Goodwill · +50 Materials' },
  },
  {
    key: 'festival_stage',
    title: 'Local Festival Parade',
    prompt: 'Organizers invited your coalition to sponsor the town square drum circle.',
    choiceA: { label: 'Sponsor Madal Stage', effectText: '-65 Funds · +20 Turnout & +50 Goodwill' },
    choiceB: { label: 'Quiet Listening Walk', effectText: '+14 Sentiment on owned hubs' },
  },
  {
    key: 'viral_rumor',
    title: 'Viral Tea-Stall Rumor',
    prompt: 'A wild meme claims you promised floating rickshaws over Pokhara lake.',
    choiceA: { label: 'Play Along & Laugh', effectText: '+75 Goodwill · +10% Morale burst' },
    choiceB: { label: 'Release Fact-Sheet', effectText: '-50 Goodwill · +120 Funds from donors' },
  },
  {
    key: 'grain_market',
    title: 'Bumper Harvest Surge',
    prompt: 'Cooperative farmers in the south celebrate a record grain week.',
    choiceA: { label: 'Back Grain Co-op', effectText: '+110 Materials · +10 Sentiment' },
    choiceB: { label: 'Host Bazaar Debate', effectText: '+135 Funds · +15 Turnout' },
  },
];

export const RALLY_BOOST_COST_GOODWILL = 55;
export const RALLY_BOOST_COOLDOWN_SEC = 26;

export interface ScandalDef {
  key: string;
  title: string;
  summary: string;
  costFunds: number;
  costGoodwill: number;
  severity: 'moderate' | 'major';
}

export const SCANDAL_EVENTS: ScandalDef[] = [
  {
    key: 'golden_flagpole',
    title: 'Mystery Golden Flagpole Receipt',
    summary: 'Reporters leaked an invoice for a suspiciously shiny brass flagpole at HQ.',
    costFunds: 115,
    costGoodwill: 65,
    severity: 'moderate',
  },
  {
    key: 'helicopter_tea',
    title: 'Overnight Helicopter Tea-Run',
    summary: 'A viral photo allegedly shows your aide chartering a chopper just for masala chai.',
    costFunds: 140,
    costGoodwill: 75,
    severity: 'major',
  },
  {
    key: 'skywalk_photo',
    title: 'Unfinished Skywalk Photo Op',
    summary: 'Investigators noticed the ribbon-cutting backdrop was painted cardboard.',
    costFunds: 110,
    costGoodwill: 60,
    severity: 'moderate',
  },
  {
    key: 'double_booked_speakers',
    title: 'Double-Booked Sound System',
    summary: 'Auditors flagged two competing bills for the exact same megaphone convoy.',
    costFunds: 125,
    costGoodwill: 70,
    severity: 'moderate',
  },
  {
    key: 'phantom_samosas',
    title: 'Phantom Samosa Catering Bill',
    summary: 'Local tea-house owners swear only 40 samosas arrived, not 4,000.',
    costFunds: 135,
    costGoodwill: 80,
    severity: 'major',
  },
];

export const NAP_DURATION_SEC = 60;
export const TRADE_FUNDS_AMOUNT = 80;
export const TRADE_GOODWILL_AMOUNT = 60;
export const TRADE_COOLDOWN_SEC = 24;
export const BREAK_TREATY_PENALTY_GW = 35;

export interface TownHallPromptDef {
  question: string;
  options: Array<{
    style: 'facts' | 'wit' | 'promise';
    label: string;
    retort: string;
  }>;
}

export const TOWN_HALL_PROMPTS: TownHallPromptDef[] = [
  {
    question: 'Your rival promised a monorail to every hill village by Tuesday. Your rebuttal?',
    options: [
      {
        style: 'facts',
        label: 'Cite the Budget',
        retort: 'Show us the engineering blueprint — even the yaks checked the math!',
      },
      {
        style: 'wit',
        label: 'Tease the Timetable',
        retort: 'Great! Will Tuesday’s train stop for masala chai or skip straight to Friday?',
      },
      {
        style: 'promise',
        label: 'Pledge Safe Roads',
        retort: 'First let us pave all-weather bus roads and sturdy footbridges right now.',
      },
    ],
  },
  {
    question: 'A caller asks why both rallies blasted competing jingles at 6 AM outside the tea stall.',
    options: [
      {
        style: 'facts',
        label: 'Quote Decibel Limits',
        retort: 'Our campaign already lowered horn volume inside hospital and school zones.',
      },
      {
        style: 'wit',
        label: 'Own the Alarm Clock',
        retort: 'Think of it as a free civic rooster — at least the kettle was already boiling!',
      },
      {
        style: 'promise',
        label: 'Offer Quiet Town-Halls',
        retort: 'Tomorrow we switch to calm neighborhood listening circles with microphones off.',
      },
    ],
  },
  {
    question: 'How will your party keep farmers energized during an unpredictable monsoon squall?',
    options: [
      {
        style: 'facts',
        label: 'Point to Grain Reserves',
        retort: 'Cooperative cold-storage depots protect 30% more paddy before the rains hit.',
      },
      {
        style: 'wit',
        label: 'Joke About Umbrellas',
        retort: 'We brought actual raincoats — not ten-page PDF speeches that melt in drizzle.',
      },
      {
        style: 'promise',
        label: 'Back Direct Subsidies',
        retort: 'Every hill terrace gets fast seed vouchers and micro-irrigation grants.',
      },
    ],
  },
  {
    question: 'Moderator: "If you win this province, what happens to the giant cardboard arch?"',
    options: [
      {
        style: 'facts',
        label: 'Recycle the Timber',
        retort: 'All rally bamboo and cardboard goes straight to local school noticeboards.',
      },
      {
        style: 'wit',
        label: 'Turn It Into a Selfie Frame',
        retort: 'We keep it up for tourists — best backdrop outside the Himalayas!',
      },
      {
        style: 'promise',
        label: 'Build a Real Chautari',
        retort: 'We replace temporary arches with shady stone benches for every ward.',
      },
    ],
  },
  {
    question: 'Students ask why high-speed internet works in posters faster than in classrooms.',
    options: [
      {
        style: 'facts',
        label: 'Detail Tower Rollout',
        retort: 'Fiber backbone reaches the bazaar first, then solar repeaters link each ridge.',
      },
      {
        style: 'wit',
        label: 'Roast the Brochure',
        retort: 'Even our Wi-Fi bars are blushing — time to install real routers, not slogans!',
      },
      {
        style: 'promise',
        label: 'Digital Campus Grant',
        retort: 'Every public school gets community hotspots and shared coding tablets.',
      },
    ],
  },
];
