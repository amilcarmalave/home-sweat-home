import type { RunnerSim } from './sim';

/**
 * Procedural music, clocked by distance, not time: one beat = one beat-length
 * of track (see content.ts), so obstacles placed on beats always land on the
 * beat, and running faster in place speeds the music up with you.
 *
 * Layers by intensity: 0 breather (kick, hats, bass), 1 set piece (+ clap,
 * chords), 2 boss (+ arp, open hats). Boost opens the filter.
 */

const NOTE = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

interface Song {
  /** Bass roots per bar (MIDI), 4-bar loop. */
  roots: number[];
  /** Chord intervals over each root. */
  chords: number[][];
  bassWave: OscillatorType;
  leadWave: OscillatorType;
}

const SONGS: Record<string, Song> = {
  // Bright and bouncy for the street: C – G – Am – F.
  outdoor: { roots: [48, 43, 45, 41], chords: [[0, 4, 7], [0, 4, 7], [0, 3, 7], [0, 4, 7]], bassWave: 'sawtooth', leadWave: 'square' },
  // Funky minor for the living room: Dm – Bb – C – A.
  indoor: { roots: [50, 46, 48, 45], chords: [[0, 3, 7], [0, 4, 7], [0, 4, 7], [0, 4, 7]], bassWave: 'square', leadWave: 'triangle' },
};

const BASS_PATTERN = [0, null, 0, 12, null, 0, 7, null]; // 8ths
const ARP = [0, 7, 12, 7, 3, 7, 12, 19];

export class Music {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private filter!: BiquadFilterNode;
  private noise!: AudioBuffer;
  private lastStep = -Infinity;
  private stageKey = '';
  muted = false;
  /** Current intensity, for the dev overlay. */
  intensity = 0;

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    try {
      const ctx = new AudioContext();
      this.master = ctx.createGain();
      this.master.gain.value = 0.42;
      this.filter = ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 6000;
      this.filter.connect(this.master).connect(ctx.destination);
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.ctx = ctx;
    } catch {
      return null;
    }
    return this.ctx;
  }

  unlock() {
    void this.ensure()?.resume();
  }

  setPaused(p: boolean) {
    if (!this.ctx) return;
    void (p ? this.ctx.suspend() : this.ctx.resume());
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.value = this.muted ? 0 : 0.42;
  }

  private sectionIntensity(sim: RunnerSim): number {
    if (sim.inBoss && sim.boss && !sim.boss.done) return 2;
    if (sim.d < sim.stage.runway) return 0;
    const secs = sim.track.sections;
    let cur = secs[0];
    for (const s of secs) if (s.z <= sim.d) cur = s;
    return cur?.id.startsWith('breather') ? 0 : 1;
  }

  /** Call every frame while playing. Schedules the next 8th notes ahead of time. */
  update(sim: RunnerSim) {
    const ctx = this.ensure();
    if (!ctx || ctx.state !== 'running') return;
    const key = `${sim.stageIndex}:${sim.track.obstacles[0]?.id ?? 0}`;
    if (key !== this.stageKey) {
      this.stageKey = key;
      this.lastStep = -Infinity;
    }
    if (sim.phase !== 'running' || sim.speed < 1) return;
    this.intensity = this.sectionIntensity(sim);
    this.filter.frequency.setTargetAtTime(sim.boosting ? 14000 : this.intensity === 0 ? 2400 : 6000, ctx.currentTime, 0.15);
    const eighthLen = sim.track.beatLen / 2;
    const pos = (sim.d - sim.stage.runway) / eighthLen;
    const song = sim.stage.setting === 'outdoor' ? SONGS.outdoor : SONGS.indoor;
    // Schedule every 8th within the next 120 ms.
    for (let n = Math.floor(pos) + 1; ; n++) {
      const dt = ((n - pos) * eighthLen) / sim.speed;
      if (dt > 0.12) break;
      if (n <= this.lastStep) continue;
      this.lastStep = n;
      if (n < 0) continue;
      this.playStep(n, ctx.currentTime + dt, song, this.intensity, sim.boosting);
    }
  }

  private playStep(n: number, t: number, song: Song, level: number, boosting: boolean) {
    const beatIn = n % 8; // 8ths in a bar of 4 beats
    const bar = Math.floor(n / 8) % song.roots.length;
    const root = song.roots[bar];
    if (beatIn % 2 === 0) this.kick(t);
    if (beatIn % 2 === 1 || level === 2) this.hat(t, beatIn % 2 === 1 ? 0.05 : 0.025, level === 2 && beatIn % 2 === 1);
    if (level >= 1 && (beatIn === 2 || beatIn === 6)) this.clap(t);
    const b = BASS_PATTERN[beatIn];
    if (b !== null) this.tone(t, NOTE(root - 12 + b), 0.16, song.bassWave, 0.09, 900);
    if (level >= 1 && beatIn === 0) for (const iv of song.chords[bar]) this.tone(t, NOTE(root + 12 + iv), 0.9, 'triangle', 0.03, 3000);
    if (level >= 2 || boosting) {
      const a = ARP[n % ARP.length];
      this.tone(t, NOTE(root + 24 + a), 0.1, song.leadWave, 0.035, 5000);
    }
  }

  private kick(t: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    g.gain.setValueAtTime(0.55, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    o.connect(g).connect(this.filter);
    o.start(t);
    o.stop(t + 0.3);
  }

  private noiseHit(t: number, len: number, gain: number, type: BiquadFilterType, freq: number) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    s.connect(f).connect(g).connect(this.filter);
    s.start(t);
    s.stop(t + len + 0.02);
  }

  private hat(t: number, gain: number, open: boolean) {
    this.noiseHit(t, open ? 0.12 : 0.04, gain, 'highpass', 7000);
  }

  private clap(t: number) {
    this.noiseHit(t, 0.14, 0.16, 'bandpass', 1500);
  }

  private tone(t: number, freq: number, len: number, type: OscillatorType, gain: number, cutoff: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(f).connect(g).connect(this.filter);
    o.start(t);
    o.stop(t + len + 0.02);
  }
}
