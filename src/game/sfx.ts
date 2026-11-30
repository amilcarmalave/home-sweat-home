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
  jump: () => tone(320, 140, { type: 'sine', to: 620, gain: 0.06 }),
  hit: () => {
    tone(150, 260, { type: 'sawtooth', to: 60, gain: 0.14 });
  },
  bonus: () => [660, 880, 1320].forEach((f, i) => tone(f, 140, { type: 'triangle', gain: 0.08, delay: i * 0.07 })),
  smash: () => tone(220, 180, { type: 'square', to: 90, gain: 0.08 }),
  ready: () => [520, 780].forEach((f, i) => tone(f, 160, { type: 'sine', gain: 0.08, delay: i * 0.1 })),
  boost: () => tone(300, 500, { type: 'sawtooth', to: 1200, gain: 0.06 }),
  beam: () => {
    tone(200, 2600, { type: 'sine', to: 900, gain: 0.07 });
    tone(203, 2600, { type: 'sine', to: 905, gain: 0.05 });
  },
};
