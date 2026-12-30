import type { ArchetypeId } from './types';

export type VoiceBarkKind = 'speech1' | 'speech2' | 'rally';

export interface VoiceBarkEvent {
  id: number;
  archetypeId: ArchetypeId;
  speakerName: string;
  archetypeName: string;
  color: string;
  kind: VoiceBarkKind;
  line: string;
  spoken: boolean;
  timestamp: number;
}

interface ArchetypeVoiceProfile {
  archetypeName: string;
  pitch: number;
  rate: number;
  volume: number;
  lines: Record<VoiceBarkKind, string[]>;
}

const VOICE_MUTED_KEY = 'ballot_peaks_voice_muted';
const RALLY_COOLDOWN_MS = 6500;
const GLOBAL_MIN_GAP_MS = 900;

const ARCHETYPE_PROFILES: Record<ArchetypeId, ArchetypeVoiceProfile> = {
  builder: {
    archetypeName: 'The Builder',
    pitch: 0.9,
    rate: 0.96,
    volume: 0.95,
    lines: {
      speech1: [
        'Pour the concrete before the monsoon hits — every valley gets a bridge!',
        'Pave the ridge road today, and every village shares tomorrow’s market!',
        'From the Terai plains to the northern pass, our builders never sleep!',
      ],
      speech2: [
        'Light up every substation and keep the turbines turning for the people!',
        'Strong roofs, paved wards, honest engineering — that is real progress!',
        'Raise the civic tower! Let the skyline prove we deliver!',
      ],
      rally: [
        'Hold the junction, crews — bring the blueprint to every ward!',
        'Keep the line moving, builders!',
      ],
    },
  },
  organizer: {
    archetypeName: 'The Organizer',
    pitch: 1.04,
    rate: 1.02,
    volume: 0.95,
    lines: {
      speech1: [
        'Shoulder to shoulder, neighbours — every booth belongs to the ward!',
        'Open the tea stalls, knock on every door, count every single voice!',
        'When the people march together, no mountain slope is too steep!',
      ],
      speech2: [
        'Youth clubs and mothers’ groups, unite — guard the ballot with pride!',
        'Listen in the chowk, organize in the gully, win with grassroots power!',
        'Our strength is never noise — it is every family standing firm!',
      ],
      rally: [
        'Rally up at the chowk, volunteers!',
        'Every doorstep counts — move out together!',
      ],
    },
  },
  reformer: {
    archetypeName: 'The Reformer',
    pitch: 1.12,
    rate: 0.98,
    volume: 0.92,
    lines: {
      speech1: [
        'Publish every ledger in daylight — honest budgets build honest districts!',
        'Zero backroom shortcuts! Every rupee should answer to the citizens!',
        'Modernize the clinics, digitize the ward, earn trust with proof!',
      ],
      speech2: [
        'Break the old syndicates — open the ballot to clean new leadership!',
        'Transparency is not a slogan; it is the foundation of a fair republic!',
        'Clean governance wins hearts in the Terai, hills, and Himalayas alike!',
      ],
      rally: [
        'Verify the tally and hold the square!',
        'Stay sharp, reformers — facts lead the way!',
      ],
    },
  },
  disruptor: {
    archetypeName: 'The Disruptor',
    pitch: 0.95,
    rate: 1.12,
    volume: 0.98,
    lines: {
      speech1: [
        'Enough polite committees! Shake up the capital and wake every ridge!',
        'Turn the megaphones up — the old playbook stops right at this chowk!',
        'Ride the momentum! When the crowd roars, the whole province listens!',
      ],
      speech2: [
        'Flood the feeds, fire up the youth — rewrite the map before dusk!',
        'No waiting in line for permission — take the spotlight to the people!',
        'Bold promises, loud drums, fast action — bring the storm!',
      ],
      rally: [
        'Crank the speakers — take the plaza now!',
        'Full energy, squad — push the crowd forward!',
      ],
    },
  },
};

function readInitialVoiceMuted(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(VOICE_MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

class VoiceBarkEngine {
  private muted = readInitialVoiceMuted();
  private globalMuted = false;
  private cachedVoice: SpeechSynthesisVoice | null = null;
  private listenerAttached = false;
  private lastSpokenAt = 0;
  private lastRallyAt = 0;
  private lineCursor: Record<string, number> = {};
  private eventSeq = 1;
  private subscribers = new Set<(event: VoiceBarkEvent) => void>();

  public isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(VOICE_MUTED_KEY, muted ? '1' : '0');
      }
    } catch {
      // Ignore storage failures in private browsing.
    }
    if (muted) {
      this.cancel();
    }
  }

  public setGlobalMuted(muted: boolean): void {
    this.globalMuted = muted;
    if (muted) {
      this.cancel();
    }
  }

  public subscribe(listener: (event: VoiceBarkEvent) => void): () => void {
    this.subscribers.add(listener);
    return () => {
      this.subscribers.delete(listener);
    };
  }

  private ensureVoiceLoaded(): SpeechSynthesisVoice | null {
    if (!this.isSupported()) return null;
    const synth = window.speechSynthesis;

    if (!this.listenerAttached) {
      this.listenerAttached = true;
      try {
        synth.addEventListener?.('voiceschanged', () => {
          this.cachedVoice = this.pickBestVoice(synth.getVoices());
        });
      } catch {
        // Older browsers may only support onvoiceschanged.
      }
    }

    if (!this.cachedVoice) {
      this.cachedVoice = this.pickBestVoice(synth.getVoices());
    }
    return this.cachedVoice;
  }

  private pickBestVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
    if (!voices || voices.length === 0) return null;
    const preferredLangs = ['en-np', 'en-in', 'en-gb', 'en-au', 'en-us', 'en'];
    for (const prefix of preferredLangs) {
      const match = voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
      if (match) return match;
    }
    return voices[0] ?? null;
  }

  private nextLine(archetypeId: ArchetypeId, kind: VoiceBarkKind): string {
    const profile = ARCHETYPE_PROFILES[archetypeId] ?? ARCHETYPE_PROFILES.organizer;
    const pool = profile.lines[kind];
    const key = `${archetypeId}:${kind}`;
    const idx = (this.lineCursor[key] ?? 0) % pool.length;
    this.lineCursor[key] = idx + 1;
    return pool[idx];
  }

  public speak(options: {
    archetypeId: ArchetypeId;
    kind: VoiceBarkKind;
    speakerName: string;
    color?: string;
    customLine?: string;
    priority?: boolean;
  }): VoiceBarkEvent | null {
    const { archetypeId, kind, speakerName, color = '#f4c84d', customLine, priority = false } = options;
    const profile = ARCHETYPE_PROFILES[archetypeId] ?? ARCHETYPE_PROFILES.organizer;
    const now = Date.now();

    if (kind === 'rally' && now - this.lastRallyAt < RALLY_COOLDOWN_MS) {
      return null;
    }
    if (!priority && now - this.lastSpokenAt < GLOBAL_MIN_GAP_MS) {
      return null;
    }

    const line = (customLine && customLine.trim()) || this.nextLine(archetypeId, kind);
    const canSpeak = this.isSupported() && !this.muted && !this.globalMuted;
    let spoken = false;

    if (canSpeak) {
      try {
        const synth = window.speechSynthesis;
        if (priority || kind === 'speech1' || kind === 'speech2') {
          synth.cancel();
        }
        const utterance = new SpeechSynthesisUtterance(line);
        const voice = this.ensureVoiceLoaded();
        if (voice) {
          utterance.voice = voice;
          utterance.lang = voice.lang;
        } else {
          utterance.lang = 'en-IN';
        }
        utterance.pitch = profile.pitch;
        utterance.rate = profile.rate;
        utterance.volume = kind === 'rally' ? profile.volume * 0.72 : profile.volume;
        synth.speak(utterance);
        spoken = true;
      } catch {
        spoken = false;
      }
    }

    this.lastSpokenAt = now;
    if (kind === 'rally') {
      this.lastRallyAt = now;
    }

    const event: VoiceBarkEvent = {
      id: this.eventSeq++,
      archetypeId,
      speakerName,
      archetypeName: profile.archetypeName,
      color,
      kind,
      line,
      spoken,
      timestamp: now,
    };

    for (const listener of this.subscribers) {
      listener(event);
    }
    return event;
  }

  public cancel(): void {
    if (!this.isSupported()) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel errors.
    }
  }
}

export const voiceBarks = new VoiceBarkEngine();
