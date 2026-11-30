/** Tiny WebAudio sound kit: no files, just tones. Audio is a nicety; failures are ignored. */
let ctx: AudioContext | null = null;

function tone(freq: number, ms: number, opts: { type?: OscillatorType; to?: number; gain?: number; delay?: number } = {}) {
  try {
    ctx ??= new AudioContext();
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t0 + ms / 1000);
    g.gain.setValueAtTime(opts.gain ?? 0.12, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + ms / 1000);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + ms / 1000);
  } catch {
    /* ignore */
  }
}

export const sfx = {
  unlock() {
    try {
      ctx ??= new AudioContext();
      void ctx.resume();
    } catch {
      /* ignore */
    }
  },
  coin(combo: number) {
    const f = 880 * Math.pow(2, Math.min(combo, 24) / 24);
    tone(f, 90, { type: 'triangle', gain: 0.07 });
    tone(f * 1.5, 120, { type: 'triangle', gain: 0.05, delay: 0.05 });
  },
  horn: (tiny = false) => {
    const f = tiny ? 900 : 330;
    tone(f, 160, { type: 'square', gain: 0.07 });
    tone(f * 1.26, 220, { type: 'square', gain: 0.06, delay: 0.17 });
  },
  bonk: () => {
    tone(180, 80, { type: 'square', to: 90, gain: 0.12 });
    tone(900, 60, { type: 'triangle', gain: 0.06, delay: 0.03 });
  },
  radio: () => {
    tone(1400, 40, { type: 'square', gain: 0.025 });
    tone(1800, 40, { type: 'square', gain: 0.02, delay: 0.05 });
  },
  land: () => tone(140, 90, { type: 'sine', to: 70, gain: 0.06 }),
  jump: () => tone(320, 140, { type: 'sine', to: 620, gain: 0.06 }),
  hit: () => {
    tone(150, 260, { type: 'sawtooth', to: 60, gain: 0.14 });
  },
  bonus: () => [660, 880, 1320].forEach((f, i) => tone(f, 140, { type: 'triangle', gain: 0.08, delay: i * 0.07 })),
  smash: () => tone(220, 180, { type: 'square', to: 90, gain: 0.08 }),
  ready: () => [520, 780].forEach((f, i) => tone(f, 160, { type: 'sine', gain: 0.08, delay: i * 0.1 })),
  boost: () => tone(300, 500, { type: 'sawtooth', to: 1200, gain: 0.06 }),
  stomp: () => {
    tone(520, 90, { type: 'square', to: 200, gain: 0.08 });
    tone(880, 120, { type: 'triangle', gain: 0.06, delay: 0.06 });
  },
  pose: () => [784, 988, 1175].forEach((f, i) => tone(f, 220, { type: 'sine', gain: 0.07, delay: i * 0.06 })),
  close: () => tone(1200, 180, { type: 'sine', to: 300, gain: 0.05 }),
  special: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 200, { type: 'triangle', gain: 0.08, delay: i * 0.07 })),
  boss: () => [196, 185, 175].forEach((f, i) => tone(f, 260, { type: 'sawtooth', gain: 0.07, delay: i * 0.22 })),
  bossHit: () => {
    tone(300, 300, { type: 'sawtooth', to: 80, gain: 0.1 });
    tone(1500, 120, { type: 'square', gain: 0.04, delay: 0.05 });
  },
  chaser: () => [220, 233].forEach((f, i) => tone(f, 180, { type: 'square', gain: 0.05, delay: i * 0.18 })),
  caught: () => {
    tone(160, 500, { type: 'sawtooth', to: 50, gain: 0.12 });
    tone(110, 500, { type: 'square', to: 40, gain: 0.06, delay: 0.1 });
  },
  beam: () => {
    tone(200, 2600, { type: 'sine', to: 900, gain: 0.07 });
    tone(203, 2600, { type: 'sine', to: 905, gain: 0.05 });
  },
};
