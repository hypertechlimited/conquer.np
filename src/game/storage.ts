import type { MatchSnapshot } from './types';

export interface SavedSoloMatch {
  savedAt: number;
  selfFactionId: string;
  snapshot: MatchSnapshot;
}

export interface AudioPreferences {
  muted: boolean;
  musicMuted: boolean;
  voiceMuted: boolean;
}

const PROGRESS_STORAGE_KEY = 'ballot_peaks_completed_missions';
const SAVED_MATCH_KEY = 'ballot_peaks_saved_match_v1';
const AUDIO_PREFS_KEY = 'ballot_peaks_audio_prefs_v1';

export function loadSavedSoloMatch(): SavedSoloMatch | null {
  try {
    const raw = localStorage.getItem(SAVED_MATCH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedSoloMatch;
    if (
      !parsed ||
      typeof parsed.savedAt !== 'number' ||
      !parsed.snapshot ||
      !Array.isArray(parsed.snapshot.factions) ||
      !Array.isArray(parsed.snapshot.provinces)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveSoloMatch(snapshot: MatchSnapshot, selfFactionId: string): SavedSoloMatch | null {
  try {
    const payload: SavedSoloMatch = {
      savedAt: Date.now(),
      selfFactionId,
      snapshot,
    };
    localStorage.setItem(SAVED_MATCH_KEY, JSON.stringify(payload));
    return payload;
  } catch {
    return null;
  }
}

export function clearSavedSoloMatch(): void {
  try {
    localStorage.removeItem(SAVED_MATCH_KEY);
  } catch {
    // ignore storage errors
  }
}

export function loadCompletedMissions(): number[] {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'number') : [];
  } catch {
    return [];
  }
}

export function saveCompletedMissions(ids: number[]): void {
  try {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // ignore storage quota errors
  }
}

export function loadAudioPrefs(): AudioPreferences {
  try {
    const raw = localStorage.getItem(AUDIO_PREFS_KEY);
    if (!raw) return { muted: false, musicMuted: false, voiceMuted: false };
    const parsed = JSON.parse(raw) as Partial<AudioPreferences>;
    return {
      muted: Boolean(parsed.muted),
      musicMuted: Boolean(parsed.musicMuted),
      voiceMuted: Boolean(parsed.voiceMuted),
    };
  } catch {
    return { muted: false, musicMuted: false, voiceMuted: false };
  }
}

export function saveAudioPrefs(prefs: AudioPreferences): void {
  try {
    localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}
