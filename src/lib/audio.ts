type Volumes = { hits: number; misses: number; music: number };

interface ShotProfile {
  thumpStart: number;
  thumpEnd: number;
  thumpGain: number;
  thumpDur: number;
  noiseDur: number;
  noiseGain: number;
  noiseType: BiquadFilterType;
  noiseFreq: number;
  noiseQ: number;
  crackFreq: number;
  crackGain: number;
  crackDur: number;
  tailGain: number;
  tailDur: number;
  tailFreq: number;
}

const SHOT_PROFILES: Record<string, ShotProfile> = {
  ak: { thumpStart: 118, thumpEnd: 42, thumpGain: 0.95, thumpDur: 0.16, noiseDur: 0.2, noiseGain: 0.8, noiseType: 'bandpass', noiseFreq: 950, noiseQ: 0.7, crackFreq: 1900, crackGain: 0.32, crackDur: 0.045, tailGain: 0.16, tailDur: 0.28, tailFreq: 420 },
  m4: { thumpStart: 135, thumpEnd: 55, thumpGain: 0.72, thumpDur: 0.11, noiseDur: 0.15, noiseGain: 0.72, noiseType: 'bandpass', noiseFreq: 1350, noiseQ: 0.8, crackFreq: 2500, crackGain: 0.3, crackDur: 0.035, tailGain: 0.1, tailDur: 0.22, tailFreq: 620 },
  scar: { thumpStart: 122, thumpEnd: 48, thumpGain: 0.82, thumpDur: 0.13, noiseDur: 0.17, noiseGain: 0.75, noiseType: 'bandpass', noiseFreq: 1100, noiseQ: 0.75, crackFreq: 2100, crackGain: 0.3, crackDur: 0.04, tailGain: 0.12, tailDur: 0.24, tailFreq: 520 },
  smg: { thumpStart: 165, thumpEnd: 72, thumpGain: 0.52, thumpDur: 0.075, noiseDur: 0.095, noiseGain: 0.62, noiseType: 'highpass', noiseFreq: 700, noiseQ: 0.6, crackFreq: 2900, crackGain: 0.26, crackDur: 0.025, tailGain: 0.05, tailDur: 0.1, tailFreq: 900 },
  shotgun: { thumpStart: 95, thumpEnd: 30, thumpGain: 1.1, thumpDur: 0.28, noiseDur: 0.42, noiseGain: 1.0, noiseType: 'lowpass', noiseFreq: 1400, noiseQ: 0.5, crackFreq: 1200, crackGain: 0.38, crackDur: 0.06, tailGain: 0.3, tailDur: 0.5, tailFreq: 260 },
  sniper: { thumpStart: 110, thumpEnd: 28, thumpGain: 1.15, thumpDur: 0.3, noiseDur: 0.3, noiseGain: 0.95, noiseType: 'bandpass', noiseFreq: 1700, noiseQ: 0.55, crackFreq: 3400, crackGain: 0.45, crackDur: 0.05, tailGain: 0.35, tailDur: 0.75, tailFreq: 300 },
  pistol: { thumpStart: 175, thumpEnd: 68, thumpGain: 0.62, thumpDur: 0.09, noiseDur: 0.11, noiseGain: 0.7, noiseType: 'highpass', noiseFreq: 550, noiseQ: 0.6, crackFreq: 2700, crackGain: 0.32, crackDur: 0.03, tailGain: 0.09, tailDur: 0.16, tailFreq: 700 },
  deagle: { thumpStart: 128, thumpEnd: 40, thumpGain: 1.0, thumpDur: 0.18, noiseDur: 0.22, noiseGain: 0.9, noiseType: 'bandpass', noiseFreq: 1050, noiseQ: 0.6, crackFreq: 2300, crackGain: 0.4, crackDur: 0.04, tailGain: 0.2, tailDur: 0.34, tailFreq: 360 },
  lmg: { thumpStart: 112, thumpEnd: 42, thumpGain: 0.86, thumpDur: 0.14, noiseDur: 0.18, noiseGain: 0.78, noiseType: 'bandpass', noiseFreq: 820, noiseQ: 0.65, crackFreq: 1700, crackGain: 0.3, crackDur: 0.04, tailGain: 0.14, tailDur: 0.26, tailFreq: 380 },
};

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private hitBus: GainNode | null = null;
  private missBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private weaponBus: GainNode | null = null;
  private uiBus: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private vol: Volumes = { hits: 0.7, misses: 0.5, music: 0.3 };
  private musicTimer: number | null = null;
  private musicBarIndex = 0;
  private musicDuck = 1;
  private musicRunning = false;

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    try {
      const Ctor: typeof AudioContext | undefined =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      const ctx = new Ctor();
      this.ctx = ctx;
      const master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(ctx.destination);
      this.master = master;
      this.hitBus = ctx.createGain();
      this.missBus = ctx.createGain();
      this.musicBus = ctx.createGain();
      this.weaponBus = ctx.createGain();
      this.uiBus = ctx.createGain();
      this.hitBus.connect(master);
      this.missBus.connect(master);
      this.musicBus.connect(master);
      this.weaponBus.connect(master);
      this.uiBus.connect(master);
      this.applyVolumes();

      const len = Math.floor(ctx.sampleRate * 1.2);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      return ctx;
    } catch {
      return null;
    }
  }

  /** Must be called from a user gesture (click / key press). Safe to call many times. */
  unlock(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    if (!this.musicRunning) this.startMusic();
  }

  setVolumes(v: Partial<Volumes>): void {
    this.vol = { ...this.vol, ...v };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.hitBus || !this.missBus || !this.musicBus || !this.weaponBus || !this.uiBus) return;
    const t = this.ctx.currentTime;
    this.hitBus.gain.setTargetAtTime(Math.pow(this.vol.hits, 1.6) * 0.85, t, 0.03);
    this.missBus.gain.setTargetAtTime(Math.pow(this.vol.misses, 1.6) * 0.65, t, 0.03);
    this.musicBus.gain.setTargetAtTime(this.vol.music * 0.55 * this.musicDuck, t, 0.08);
    this.weaponBus.gain.setTargetAtTime(0.72, t, 0.03);
    this.uiBus.gain.setTargetAtTime(0.55, t, 0.03);
  }

  /** Duck the music slightly while in a run. */
  setDuck(v: number): void {
    this.musicDuck = Math.max(0.2, Math.min(1, v));
    this.applyVolumes();
  }

  private noiseSource(ctx: AudioContext): AudioBufferSourceNode {
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf || ctx.createBuffer(1, 1, ctx.sampleRate);
    return src;
  }

  private env(ctx: AudioContext, dest: AudioNode, t0: number, attack: number, dur: number, peak: number): GainNode {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    g.connect(dest);
    return g;
  }

  private tone(
    ctx: AudioContext,
    dest: AudioNode,
    t0: number,
    type: OscillatorType,
    f0: number,
    f1: number,
    dur: number,
    peak: number,
    attack = 0.004,
  ): void {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, f0), t0);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = this.env(ctx, dest, t0, attack, dur, peak);
    osc.connect(g);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  private noise(
    ctx: AudioContext,
    dest: AudioNode,
    t0: number,
    type: BiquadFilterType,
    freq: number,
    q: number,
    dur: number,
    peak: number,
    attack = 0.003,
    freqEnd?: number,
  ): void {
    const src = this.noiseSource(ctx);
    src.playbackRate.value = 0.85 + Math.random() * 0.3;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t0);
    filter.Q.value = q;
    if (freqEnd) filter.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t0 + dur);
    const g = this.env(ctx, dest, t0, attack, dur, peak);
    src.connect(filter);
    filter.connect(g);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + dur + 0.03);
  }

  playShot(sound: string, scoped = false): void {
    const ctx = this.ensure();
    if (!ctx || !this.weaponBus) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    const p = SHOT_PROFILES[sound] || SHOT_PROFILES.m4;
    const t = ctx.currentTime + 0.002;
    const vary = 0.94 + Math.random() * 0.12;
    const out = this.weaponBus;
    const scopedMul = scoped ? 0.82 : 1;

    // Low thump
    this.tone(ctx, out, t, 'sine', p.thumpStart * vary, p.thumpEnd, p.thumpDur, p.thumpGain * 0.9 * scopedMul, 0.002);
    this.tone(ctx, out, t, 'triangle', p.thumpStart * 1.6 * vary, p.thumpEnd * 1.4, p.thumpDur * 0.65, p.thumpGain * 0.32 * scopedMul, 0.002);
    // Main noise burst
    this.noise(ctx, out, t, p.noiseType, p.noiseFreq * vary, p.noiseQ, p.noiseDur, p.noiseGain * scopedMul, 0.002, p.noiseFreq * 0.55);
    // Sharp crack
    this.noise(ctx, out, t, 'bandpass', p.crackFreq * vary, 1.2, p.crackDur, p.crackGain * scopedMul, 0.001);
    // Tail / room reflection
    if (p.tailGain > 0) {
      this.noise(ctx, out, t + 0.025, 'lowpass', p.tailFreq, 0.5, p.tailDur, p.tailGain * 0.7, 0.025, p.tailFreq * 0.6);
    }
    // Extra mechanical click for pumps / bolts
    if (sound === 'shotgun') {
      this.mechClick(out, t + 0.3, 900, 0.18);
      this.mechClick(out, t + 0.42, 620, 0.14);
    } else if (sound === 'sniper') {
      this.mechClick(out, t + 0.46, 820, 0.12);
      this.mechClick(out, t + 0.58, 1100, 0.1);
    }
  }

  private mechClick(dest: AudioNode, t: number, freq: number, gain: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.noise(ctx, dest, t, 'bandpass', freq, 3, 0.035, gain, 0.002);
    this.tone(ctx, dest, t, 'square', freq * 0.55, freq * 0.4, 0.025, gain * 0.25, 0.002);
  }

  playHit(kind: 'hit' | 'crit' | 'armor' | 'track' = 'hit'): void {
    const ctx = this.ensure();
    if (!ctx || !this.hitBus) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    const t = ctx.currentTime + 0.001;
    const out = this.hitBus;
    const base = kind === 'crit' ? 1180 : kind === 'armor' ? 720 : kind === 'track' ? 980 : 880;
    const mul = 0.96 + Math.random() * 0.08;
    if (kind === 'armor') {
      this.tone(ctx, out, t, 'triangle', 1900 * mul, 1650, 0.07, 0.26, 0.001);
      this.tone(ctx, out, t, 'square', 2650 * mul, 2400, 0.045, 0.12, 0.001);
      this.noise(ctx, out, t, 'bandpass', 2300, 2.5, 0.09, 0.28, 0.001);
      return;
    }
    this.tone(ctx, out, t, 'sine', base * mul, base * mul * 0.985, 0.07, kind === 'track' ? 0.14 : 0.36, 0.0015);
    this.tone(ctx, out, t, 'triangle', base * 1.5 * mul, base * 1.5 * mul, 0.055, kind === 'track' ? 0.07 : 0.18, 0.0015);
    if (kind === 'crit') {
      this.tone(ctx, out, t + 0.025, 'sine', base * 2 * mul, base * 2 * mul, 0.12, 0.22, 0.002);
      this.noise(ctx, out, t, 'highpass', 3200, 0.8, 0.07, 0.18, 0.001);
    } else if (kind === 'hit') {
      this.noise(ctx, out, t, 'highpass', 3600, 0.9, 0.028, 0.16, 0.001);
    }
  }

  playMiss(): void {
    const ctx = this.ensure();
    if (!ctx || !this.missBus) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    const t = ctx.currentTime + 0.001;
    this.noise(ctx, this.missBus, t, 'lowpass', 520, 0.7, 0.06, 0.38, 0.002);
    this.tone(ctx, this.missBus, t, 'sine', 150, 95, 0.07, 0.25, 0.002);
  }

  playStreak(level: number): void {
    const ctx = this.ensure();
    if (!ctx || !this.hitBus) return;
    const t = ctx.currentTime + 0.02;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    const up = Math.min(level, 5);
    for (let i = 0; i < up; i++) {
      this.tone(ctx, this.hitBus, t + i * 0.055, 'triangle', notes[i % notes.length], notes[i % notes.length], 0.16, 0.17, 0.004);
      this.tone(ctx, this.hitBus, t + i * 0.055, 'sine', notes[i % notes.length] * 2, notes[i % notes.length] * 2, 0.1, 0.05, 0.004);
    }
  }

  playEmpty(): void {
    const ctx = this.ensure();
    if (!ctx || !this.uiBus) return;
    const t = ctx.currentTime + 0.001;
    this.mechClick(this.uiBus, t, 1700, 0.35);
  }

  playReload(duration = 2): void {
    const ctx = this.ensure();
    if (!ctx || !this.uiBus) return;
    const t = ctx.currentTime + 0.01;
    this.mechClick(this.uiBus, t + 0.06, 760, 0.26);
    this.mechClick(this.uiBus, t + duration * 0.52, 560, 0.22);
    this.mechClick(this.uiBus, t + duration * 0.86, 980, 0.32);
    this.mechClick(this.uiBus, t + duration * 0.93, 1280, 0.28);
  }

  playClick(): void {
    const ctx = this.ensure();
    if (!ctx || !this.uiBus) return;
    const t = ctx.currentTime + 0.001;
    this.tone(ctx, this.uiBus, t, 'sine', 620, 820, 0.045, 0.13, 0.003);
  }

  playHover(): void {
    const ctx = this.ensure();
    if (!ctx || !this.uiBus) return;
    const t = ctx.currentTime + 0.001;
    this.tone(ctx, this.uiBus, t, 'sine', 1100, 1250, 0.025, 0.035, 0.003);
  }

  playFinish(good = true): void {
    const ctx = this.ensure();
    const bus = this.hitBus;
    if (!ctx || !bus) return;
    const t = ctx.currentTime + 0.03;
    const notes = good ? [392, 523.25, 659.25, 783.99, 1046.5] : [392, 349.23, 293.66, 261.63];
    notes.forEach((f, i) => {
      this.tone(ctx, bus, t + i * 0.11, 'triangle', f, f, 0.34, 0.2, 0.006);
      this.tone(ctx, bus, t + i * 0.11, 'sine', f * 0.5, f * 0.5, 0.36, 0.1, 0.006);
    });
  }

  /* ───────────── ambient music ───────────── */

  private startMusic(): void {
    if (this.musicRunning) return;
    const ctx = this.ensure();
    if (!ctx) return;
    this.musicRunning = true;
    this.musicBar();
    this.musicTimer = window.setInterval(() => this.musicBar(), 4600);
  }

  private musicBar(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || ctx.state === 'closed') return;
    const t = ctx.currentTime + 0.08;
    const out = this.musicBus;
    // Dark minor progression: Am, Fmaj7, Dm, Em(add9). Each bar is 4.6 seconds.
    const chords: number[][] = [
      [55.0, 110.0, 164.81, 220.0, 261.63],
      [43.65, 87.31, 130.81, 220.0, 329.63],
      [36.71, 73.42, 146.83, 174.61, 261.63],
      [41.2, 82.41, 123.47, 196.0, 293.66],
    ];
    const melodies: number[][] = [
      [440, 523.25, 659.25, 523.25],
      [349.23, 440, 523.25, 440],
      [349.23, 440, 587.33, 523.25],
      [392, 493.88, 587.33, 493.88],
    ];
    const idx = this.musicBarIndex % 4;
    const chord = chords[idx];
    const dur = 4.9;
    chord.forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = i < 2 ? 'sine' : i === 2 ? 'triangle' : 'sine';
      osc.frequency.value = f;
      osc.detune.value = i % 2 === 0 ? -4 : 5;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 520 + i * 120;
      filter.Q.value = 0.4;
      const g = ctx.createGain();
      const peak = (i === 0 ? 0.16 : 0.07) / chord.length * 2.2;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 1.3);
      g.gain.setValueAtTime(peak, t + dur - 1.6);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      osc.connect(filter);
      filter.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    });
    // Sparse, soft plucks
    const mel = melodies[idx];
    const offsets = [0.75, 1.85, 2.95, 3.65];
    mel.forEach((f, i) => {
      const t0 = t + offsets[i];
      this.tone(ctx, out, t0, 'triangle', f, f, 0.55, 0.045, 0.02);
      this.tone(ctx, out, t0, 'sine', f * 2, f * 2, 0.34, 0.018, 0.02);
    });
    // Soft sub pulse
    for (let b = 0; b < 4; b++) {
      const t0 = t + b * 1.15;
      this.tone(ctx, out, t0, 'sine', 58, 44, 0.34, 0.12, 0.015);
    }
    this.musicBarIndex++;
  }
}

export const audio = new AudioEngine();
