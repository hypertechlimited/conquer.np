// Synth-traditional Nepali folk audio engine (Bansuri flute, Madal groove, Sarangi drone)
// Uses pentatonic Raga Bhupali / Pahadi scale anchored in D (D - E - F# - A - B).

const SCALE_D = [
  293.66, // D4 (Sa)
  329.63, // E4 (Re)
  369.99, // F#4 (Ga)
  440.0,  // A4 (Pa)
  493.88, // B4 (Dha)
  587.33, // D5 (Sa')
  659.25, // E5 (Re')
  739.99, // F#5 (Ga')
];

// Traditional lyrical Nepali folk phrases (indices into SCALE_D, -1 = rest)
const BANSURI_PHRASES: number[][] = [
  [0, 1, 2, -1, 3, 2, 1, 0],
  [3, 4, 5, -1, 4, 3, 2, -1],
  [2, 3, 4, 5, 6, 5, 4, 3],
  [5, 4, 3, 2, 1, 2, 0, -1],
];

// Madal 16-step folk groove: D = Dhin (resonant bass+mid), T = Ta (crisp slap), K = Kri (light roll), . = rest
const MADAL_CALM =   'D...T...D...T...';
const MADAL_MARCH =  'D..TD.T.D.K.T.K.';
const MADAL_CLASH =  'D.TTD.KTD.TTDKKT';

export type MusicMood = 'calm' | 'march' | 'clash';

class ProceduralAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windStarted = false;

  private musicTimer: number | null = null;
  private musicPlaying = false;
  private stepIdx = 0;
  private phraseIdx = 0;
  private intensity = 0.12;
  private targetIntensity = 0.12;

  public muted = false;
  public musicMuted = false;

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        this.ctx = new AudioCtor();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.9;
        this.masterGain.connect(this.ctx.destination);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = this.musicMuted ? 0 : 0.42;
        this.musicGain.connect(this.masterGain);

        this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = ctx.sampleRate * 0.5;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  private ensureDrone(ctx: AudioContext): void {
    if (this.droneGain || !this.musicGain) return;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.value = 0.055;

    // Warm D3 + A3 bowed tanpura/sarangi fifth drone
    const freqs = [146.83, 220.0];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = idx === 0 ? 0.45 : 0.3;
      osc.connect(g);
      g.connect(filter);
      osc.start();
    });

    filter.connect(gain);
    gain.connect(this.musicGain);
    this.droneFilter = filter;
    this.droneGain = gain;
  }

  setMusicMuted(mute: boolean): void {
    this.musicMuted = mute;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(mute ? 0 : 0.42, this.ctx.currentTime, 0.08);
    }
  }

  setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.9, this.ctx.currentTime, 0.06);
    }
  }

  setIntensity(value: number): void {
    this.targetIntensity = Math.max(0, Math.min(1, value));
  }

  getIntensity(): number {
    return this.intensity;
  }

  getMusicMood(): MusicMood {
    if (this.intensity >= 0.62) return 'clash';
    if (this.intensity >= 0.28) return 'march';
    return 'calm';
  }

  startSoundtrack(): void {
    if (this.musicPlaying) return;
    const ctx = this.ensure();
    if (!ctx) return;
    this.ensureDrone(ctx);
    this.musicPlaying = true;
    this.scheduleNextStep();
  }

  stopSoundtrack(): void {
    this.musicPlaying = false;
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private scheduleNextStep(): void {
    if (!this.musicPlaying) return;
    // Smoothly track target clash intensity
    this.intensity += (this.targetIntensity - this.intensity) * 0.14;

    const ctx = this.ctx;
    if (ctx && !this.muted && !this.musicMuted && this.musicGain && ctx.state === 'running') {
      const now = ctx.currentTime;
      const lvl = this.intensity;

      // Update drone warmth with intensity
      if (this.droneFilter && this.droneGain) {
        this.droneFilter.frequency.setTargetAtTime(280 + lvl * 380, now, 0.18);
        this.droneGain.gain.setTargetAtTime(0.045 + lvl * 0.045, now, 0.18);
      }

      // 1. Madal drum groove
      const pattern = lvl >= 0.62 ? MADAL_CLASH : lvl >= 0.28 ? MADAL_MARCH : MADAL_CALM;
      const hit = pattern[this.stepIdx % 16];
      if (hit === 'D') this.playMadalBass(ctx, now, 0.11 + lvl * 0.09);
      else if (hit === 'T') this.playMadalSlap(ctx, now, 0.065 + lvl * 0.075);
      else if (hit === 'K') this.playMadalRoll(ctx, now, 0.038 + lvl * 0.055);

      // 2. Bansuri flute melody (plays every 2 steps in march/clash, sparser in calm)
      const phrase = BANSURI_PHRASES[this.phraseIdx % BANSURI_PHRASES.length];
      if (this.stepIdx % 2 === 0) {
        const noteIdx = phrase[(this.stepIdx / 2) % phrase.length];
        const allowCalmNote = lvl >= 0.22 || this.stepIdx % 4 === 0;
        if (noteIdx >= 0 && allowCalmNote) {
          const octaveBoost = lvl >= 0.72 && noteIdx < 4 && this.stepIdx % 8 === 0 ? 2 : 1;
          this.playBansuri(ctx, now, SCALE_D[noteIdx] * octaveBoost, lvl >= 0.6 ? 0.28 : 0.44, 0.06 + lvl * 0.035);
        }
      }

      // 3. Sarangi plucked ostinato fades in during active marches & clashes
      if (lvl >= 0.3 && (this.stepIdx % 2 === 1 || lvl >= 0.68)) {
        const pluckNotes = [0, 3, 2, 4, 3, 5, 4, 2];
        const f = SCALE_D[pluckNotes[this.stepIdx % pluckNotes.length]] * (lvl >= 0.68 ? 1 : 0.5);
        this.playSarangiPluck(ctx, now, f, (lvl - 0.25) * 0.065);
      }
    }

    this.stepIdx++;
    if (this.stepIdx % 16 === 0) {
      this.phraseIdx = (this.phraseIdx + 1) % BANSURI_PHRASES.length;
    }

    // Dynamic tempo: 185ms/step (~81 BPM 16ths) when calm -> 125ms/step (~120 BPM) during fierce clashes
    const stepMs = Math.round(185 - this.intensity * 60);
    this.musicTimer = window.setTimeout(() => this.scheduleNextStep(), stepMs);
  }

  private playMadalBass(ctx: AudioContext, now: number, vol: number): void {
    if (!this.musicGain) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(148, now);
    osc.frequency.exponentialRampToValueAtTime(64, now + 0.14);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  private playMadalSlap(ctx: AudioContext, now: number, vol: number): void {
    if (!this.musicGain) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(175, now + 0.065);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 0.095);

    if (this.noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1850;
      bp.Q.value = 2.4;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(vol * 0.48, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.musicGain);
      n.start(now);
      n.stop(now + 0.055);
    }
  }

  private playMadalRoll(ctx: AudioContext, now: number, vol: number): void {
    if (!this.musicGain) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(125, now + 0.05);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  private playBansuri(ctx: AudioContext, now: number, freq: number, dur: number, vol: number): void {
    if (!this.musicGain) return;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    lfo.type = 'sine';
    lfo.frequency.value = 5.4;
    lfoGain.gain.value = freq * 0.011;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1700, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.045);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.musicGain);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + dur + 0.03);
    lfo.stop(now + dur + 0.03);

    // Subtle flute breath airiness
    if (this.noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq * 2.1;
      bp.Q.value = 6;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.linearRampToValueAtTime(vol * 0.16, now + 0.03);
      ng.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.7);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.musicGain);
      n.start(now);
      n.stop(now + dur * 0.75);
    }
  }

  private playSarangiPluck(ctx: AudioContext, now: number, freq: number, vol: number): void {
    if (!this.musicGain) return;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.16);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  // Warm Madal drum tap for move/order clicks
  playOrder(): void {
    const ctx = this.ensure();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.14);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  // Soft wooden tap for building placement
  playBuild(): void {
    const ctx = this.ensure();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240 + i * 90, t);
      osc.frequency.exponentialRampToValueAtTime(110, t + 0.09);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.11);
    }
  }

  // Megaphone speech blast chord
  playSpeech(): void {
    const ctx = this.ensure();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const freqs = [293.66, 369.99, 440];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now + idx * 0.04);
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1100, now);
      filter.Q.setValueAtTime(2.2, now);
      gain.gain.setValueAtTime(0.001, now + idx * 0.04);
      gain.gain.linearRampToValueAtTime(0.075, now + idx * 0.04 + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.04);
      osc.stop(now + 0.58);
    });
  }

  // Celebratory Himalayan brass fanfare on province flip
  playCapture(): void {
    const ctx = this.ensure();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99];
    notes.forEach((n, i) => {
      const t = now + i * 0.1;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }

  // Bright pentatonic chime on unlocking a satirical trophy
  playTrophyUnlock(): void {
    const ctx = this.ensure();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [587.33, 739.99, 880.0, 1174.66];
    notes.forEach((n, i) => {
      const t = now + i * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.095, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  // Subtle acoustic blip during distant megaphone skirmish
  playMegaphoneBlip(): void {
    const ctx = this.ensure();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.07);
    gain.gain.setValueAtTime(0.022, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  // Continuous filtered mountain wind / storm ambience
  updateAmbience(weather: 'clear' | 'monsoon' | 'heatwave' | 'blizzard' | 'flash_flood', nightFactor: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || !this.noiseBuffer || this.muted || ctx.state !== 'running') return;
    if (!this.windStarted) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 320;
      filter.Q.value = 1.4;
      const gain = ctx.createGain();
      gain.gain.value = 0.0;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start();
      this.windFilter = filter;
      this.windGain = gain;
      this.windStarted = true;
    }
    if (!this.windFilter || !this.windGain) return;
    const now = ctx.currentTime;
    let targetVol = 0.015 + nightFactor * 0.015;
    let targetFreq = 260 + nightFactor * 90;
    let targetQ = 1.6;
    if (weather === 'blizzard') {
      targetVol = 0.095;
      targetFreq = 640;
      targetQ = 2.6;
    } else if (weather === 'flash_flood') {
      targetVol = 0.1;
      targetFreq = 420;
      targetQ = 0.9;
    } else if (weather === 'monsoon') {
      targetVol = 0.06;
      targetFreq = 780;
      targetQ = 0.7;
    } else if (weather === 'heatwave') {
      targetVol = 0.012;
      targetFreq = 190;
      targetQ = 1.2;
    }
    this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.35);
    this.windFilter.Q.setTargetAtTime(targetQ, now, 0.35);
    this.windGain.gain.setTargetAtTime(targetVol, now, 0.35);
  }

  // Rolling Himalayan thunder rumble during severe storms
  playThunder(): void {
    const ctx = this.ensure();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(220, now);
    lp.frequency.exponentialRampToValueAtTime(55, now + 1.4);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
    src.connect(lp);
    lp.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 1.65);
  }

  // Low brass mountain horn warning for incoming blizzard or flash flood
  playStormWarning(): void {
    const ctx = this.ensure();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.42;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(i === 0 ? 146.83 : 130.81, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(480, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.38);
    }
  }

  // Radio-tuning chime & nationwide broadcast sweep
  playBroadcastSweep(): void {
    const ctx = this.ensure();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.085, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  // Solemn brass chord for Constitutional Reform ratification
  playReformRatified(): void {
    const ctx = this.ensure();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const chord = [196.0, 293.66, 369.99, 440.0, 587.33];
    chord.forEach((f, idx) => {
      const t = now + idx * 0.07;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = idx < 2 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(980, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.08, t + 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.05);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 1.1);
    });
  }

  // Ballot stamp chime for referendum vote / lobbying endorsement
  playReferendumVote(): void {
    const ctx = this.ensure();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [392.0, 523.25];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.06;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.075, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  // Low descending chord when a referendum falls short of threshold
  playReferendumFailed(): void {
    const ctx = this.ensure();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [246.94, 196.0, 146.83];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.14;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(520, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.07, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  // Mechanical engine stall alert when a convoy breaks down in a blizzard
  playConvoyBreakdown(): void {
    const ctx = this.ensure();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.42);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.095, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.46);
  }

  // Crisp wrench/engine rev confirmation when a convoy is repaired
  playConvoyRepaired(): void {
    const ctx = this.ensure();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.22);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }
}

export const gameAudio = new ProceduralAudio();
