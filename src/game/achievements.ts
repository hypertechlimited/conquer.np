export type TrophyRarity = 'bronze' | 'silver' | 'gold' | 'peak';

export interface TrophyDef {
  id: string;
  title: string;
  subtitle: string;
  caption: string;
  rarity: TrophyRarity;
  goal: number;
  statKey: keyof TrophyStats;
}

export interface TrophyStats {
  matchesFinished: number;
  wins: number;
  landslideWins: number;
  coalitionWins: number;
  masterWins: number;
  cleanSweepWins: number;
  campaignCompleted: number;
  scandalsContained: number;
  pactsSigned: number;
  policiesEnacted: number;
  speechesDelivered: number;
  votersPersuaded: number;
  monsoonCaptures: number;
  debatesWon: number;
}

export interface TrophyProgressData {
  stats: TrophyStats;
  unlockedIds: string[];
  unlockedAt: Record<string, string>;
}

const STORAGE_KEY = 'ballot_peaks_trophies_v1';

export const DEFAULT_TROPHY_STATS: TrophyStats = {
  matchesFinished: 0,
  wins: 0,
  landslideWins: 0,
  coalitionWins: 0,
  masterWins: 0,
  cleanSweepWins: 0,
  campaignCompleted: 0,
  scandalsContained: 0,
  pactsSigned: 0,
  policiesEnacted: 0,
  speechesDelivered: 0,
  votersPersuaded: 0,
  monsoonCaptures: 0,
  debatesWon: 0,
};

export const TROPHY_DEFS: TrophyDef[] = [
  {
    id: 'chai_regular',
    title: 'Chai-House Regular',
    subtitle: 'Finish 1 match',
    caption: 'Debated policy until the masala chai ran cold.',
    rarity: 'bronze',
    goal: 1,
    statKey: 'matchesFinished',
  },
  {
    id: 'megaphone_maestro',
    title: 'Megaphone Maestro',
    subtitle: 'Deliver 15 speeches',
    caption: 'Heard clearly across two valleys and one stubborn yak.',
    rarity: 'silver',
    goal: 15,
    statKey: 'speechesDelivered',
  },
  {
    id: 'samosa_magnet',
    title: 'Samosa Magnet',
    subtitle: 'Persuade 100 voters',
    caption: 'Half the crowd came for the speech; everyone stayed for snacks.',
    rarity: 'bronze',
    goal: 100,
    statKey: 'votersPersuaded',
  },
  {
    id: 'teflon_manifesto',
    title: 'Teflon Manifesto',
    subtitle: 'Contain 5 investigative scandals',
    caption: 'Even the golden flagpole invoice could not dent your turnout.',
    rarity: 'gold',
    goal: 5,
    statKey: 'scandalsContained',
  },
  {
    id: 'landslide_victory',
    title: 'Himalayan Landslide',
    subtitle: 'Win with 5+ provinces held',
    caption: 'Swept Himal, Pahad, and Terai like a crisp spring wind.',
    rarity: 'gold',
    goal: 1,
    statKey: 'landslideWins',
  },
  {
    id: 'joint_ticket_maestro',
    title: 'Joint-Ticket Maestro',
    subtitle: 'Win in a Coalition',
    caption: 'Shared the stage, the banner, and the post-election mithai.',
    rarity: 'silver',
    goal: 1,
    statKey: 'coalitionWins',
  },
  {
    id: 'chautari_diplomat',
    title: 'Chautari Diplomat',
    subtitle: 'Sign 3 treaties or pacts',
    caption: 'Solved a tense showdown beneath a shady banyan tree.',
    rarity: 'silver',
    goal: 3,
    statKey: 'pactsSigned',
  },
  {
    id: 'paperwork_samurai',
    title: 'Paperwork Samurai',
    subtitle: 'Enact 10 policies',
    caption: 'Stamped every triplicate reform without losing a single pen.',
    rarity: 'silver',
    goal: 10,
    statKey: 'policiesEnacted',
  },
  {
    id: 'rain_or_shine',
    title: 'Rain-or-Shine Rally',
    subtitle: 'Hold a flip during Monsoon',
    caption: 'Umbrellas up, speakers humming, drums beating through the squall.',
    rarity: 'silver',
    goal: 1,
    statKey: 'monsoonCaptures',
  },
  {
    id: 'zero_drama_ticket',
    title: 'Zero-Drama Ticket',
    subtitle: 'Win without deflecting a scandal',
    caption: 'An unusually calm press cycle that baffled every columnist.',
    rarity: 'gold',
    goal: 1,
    statKey: 'cleanSweepWins',
  },
  {
    id: 'summit_tactician',
    title: 'Summit Tactician',
    subtitle: 'Defeat Master AI',
    caption: 'Out-campaigned the sharpest bot on the Kathmandu ridge.',
    rarity: 'peak',
    goal: 1,
    statKey: 'masterWins',
  },
  {
    id: 'federal_tour',
    title: 'Grand Federal Tour',
    subtitle: 'Complete all 3 Campaign missions',
    caption: 'From Bagmati valleys to all seven federal provincial hubs.',
    rarity: 'peak',
    goal: 3,
    statKey: 'campaignCompleted',
  },
  {
    id: 'primetime_closer',
    title: 'Prime-Time Closer',
    subtitle: 'Win 3 televised town-hall debates',
    caption: 'Out-quipped rival candidates before the commercial break.',
    rarity: 'gold',
    goal: 3,
    statKey: 'debatesWon',
  },
];

export const RARITY_STYLES: Record<TrophyRarity, { label: string; color: string; border: string; bg: string }> = {
  bronze: {
    label: 'Bronze',
    color: '#d9a06a',
    border: 'rgba(217, 160, 106, 0.45)',
    bg: 'rgba(217, 160, 106, 0.1)',
  },
  silver: {
    label: 'Silver',
    color: '#c7d2df',
    border: 'rgba(199, 210, 223, 0.45)',
    bg: 'rgba(199, 210, 223, 0.1)',
  },
  gold: {
    label: 'Gold',
    color: '#f4c84d',
    border: 'rgba(244, 200, 77, 0.55)',
    bg: 'rgba(244, 200, 77, 0.12)',
  },
  peak: {
    label: 'Peak',
    color: '#7ce0a8',
    border: 'rgba(124, 224, 168, 0.55)',
    bg: 'rgba(124, 224, 168, 0.12)',
  },
};

export function loadTrophyProgress(): TrophyProgressData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { stats: { ...DEFAULT_TROPHY_STATS }, unlockedIds: [], unlockedAt: {} };
    }
    const parsed = JSON.parse(raw) as Partial<TrophyProgressData>;
    return {
      stats: { ...DEFAULT_TROPHY_STATS, ...(parsed.stats ?? {}) },
      unlockedIds: Array.isArray(parsed.unlockedIds) ? parsed.unlockedIds : [],
      unlockedAt: parsed.unlockedAt && typeof parsed.unlockedAt === 'object' ? parsed.unlockedAt : {},
    };
  } catch {
    return { stats: { ...DEFAULT_TROPHY_STATS }, unlockedIds: [], unlockedAt: {} };
  }
}

export function saveTrophyProgress(data: TrophyProgressData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota
  }
}

export function applyTrophyDelta(
  current: TrophyProgressData,
  patch: Partial<TrophyStats>,
  absoluteCampaignCount?: number
): { next: TrophyProgressData; newlyUnlocked: TrophyDef[] } {
  const stats: TrophyStats = { ...current.stats };
  for (const k of Object.keys(patch) as Array<keyof TrophyStats>) {
    stats[k] = Math.max(0, stats[k] + (patch[k] ?? 0));
  }
  if (typeof absoluteCampaignCount === 'number') {
    stats.campaignCompleted = Math.max(stats.campaignCompleted, absoluteCampaignCount);
  }

  const unlockedIds = [...current.unlockedIds];
  const unlockedAt = { ...current.unlockedAt };
  const newlyUnlocked: TrophyDef[] = [];

  for (const def of TROPHY_DEFS) {
    if (!unlockedIds.includes(def.id) && stats[def.statKey] >= def.goal) {
      unlockedIds.push(def.id);
      unlockedAt[def.id] = new Date().toLocaleDateString();
      newlyUnlocked.push(def);
    }
  }

  const next: TrophyProgressData = { stats, unlockedIds, unlockedAt };
  saveTrophyProgress(next);
  return { next, newlyUnlocked };
}
