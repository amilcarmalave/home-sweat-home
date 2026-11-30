/**
 * Sound effects: Kenney's CC0 samples (public/audio, see public/models/CREDITS.md),
 * with the old synthesized tones as a fallback until they load or if they fail.
 * Audio is a nicety; failures are ignored.
 */
let ctx: AudioContext | null = null;
let out: GainNode | null = null;
const buffers = new Map<string, AudioBuffer>();
const BASE = `${import.meta.env.BASE_URL}audio/`;

const FILES = [
  'footstep_concrete_000', 'footstep_concrete_001', 'footstep_concrete_002', 'footstep_concrete_003',
  'footstep_wood_000', 'footstep_wood_001', 'footstep_wood_002', 'footstep_wood_003',
  'impactPunch_heavy_000', 'impactPunch_medium_000', 'impactSoft_heavy_000', 'impactSoft_medium_000',
  'impactPlate_light_000', 'impactMetal_light_000', 'impactGeneric_light_000', 'impactWood_medium_000',
  'confirmation_001', 'confirmation_002', 'confirmation_003', 'pluck_001', 'pluck_002', 'drop_001', 'drop_002',
  'glitch_001', 'glitch_002', 'error_004', 'select_001', 'maximize_004', 'switch_002', 'bong_001', 'tick_001',
];

function audio(): AudioContext | null {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      out = ctx.createGain();
      out.gain.value = 0.8;
      out.connect(ctx.destination);
    }
    return ctx;
  } catch {
    return null;
  }
}

async function loadAll() {
  const c = audio();
  if (!c) return;
  await Promise.all(
    FILES.map(async (f) => {
      try {
        const r = await fetch(`${BASE}${f}.ogg`);
        if (!r.ok) return;
        buffers.set(f, await c.decodeAudioData(await r.arrayBuffer()));
      } catch {
        /* keep the tone fallback */
      }
    }),
  );
}

/** Play a sample; false if it isn't loaded (the caller falls back to a tone). */
function sample(name: string, opts: { rate?: number; gain?: number; delay?: number } = {}): boolean {
  const c = audio();
  const b = buffers.get(name);
  if (!c || !b || !out) return false;
  const s = c.createBufferSource();
  s.buffer = b;
  s.playbackRate.value = opts.rate ?? 1;
  const g = c.createGain();
  g.gain.value = opts.gain ?? 0.6;
  s.connect(g).connect(out);
  s.start(c.currentTime + (opts.delay ?? 0));
  return true;
}

function tone(freq: number, ms: number, opts: { type?: OscillatorType; to?: number; gain?: number; delay?: number } = {}) {
  const c = audio();
  if (!c || !out) return;
  try {
    const t0 = c.currentTime + (opts.delay ?? 0);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t0 + ms / 1000);
    g.gain.setValueAtTime(opts.gain ?? 0.12, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + ms / 1000);
    osc.connect(g).connect(out);
    osc.start(t0);
    osc.stop(t0 + ms / 1000);
  } catch {
    /* ignore */
  }
}

const any = (names: string[]) => names[(Math.random() * names.length) | 0];
let loading: Promise<void> | null = null;

export const sfx = {
  unlock() {
    const c = audio();
    if (!c) return;
    void c.resume();
    loading ??= loadAll();
  },
  /** One footstep (the world calls this on each stride): concrete outside, wood inside. */
  step(indoor: boolean) {
    const n = indoor ? any(['footstep_wood_000', 'footstep_wood_001', 'footstep_wood_002', 'footstep_wood_003']) : any(['footstep_concrete_000', 'footstep_concrete_001', 'footstep_concrete_002', 'footstep_concrete_003']);
    sample(n, { gain: 0.22, rate: 0.95 + Math.random() * 0.1 });
  },
  coin(combo: number) {
    // The pickup climbs in pitch with your combo.
    const rate = Math.pow(2, Math.min(combo, 24) / 24);
    if (sample('pluck_001', { rate, gain: 0.35 })) return;
    const f = 880 * rate;
    tone(f, 90, { type: 'triangle', gain: 0.07 });
    tone(f * 1.5, 120, { type: 'triangle', gain: 0.05, delay: 0.05 });
  },
  horn: (tiny = false) => {
    const f = tiny ? 900 : 330;
    tone(f, 160, { type: 'square', gain: 0.07 });
    tone(f * 1.26, 220, { type: 'square', gain: 0.06, delay: 0.17 });
  },
  radio: () => {
    if (sample('tick_001', { gain: 0.25 })) return void sample('glitch_002', { gain: 0.12, rate: 1.5, delay: 0.04 });
    tone(1400, 40, { type: 'square', gain: 0.025 });
    tone(1800, 40, { type: 'square', gain: 0.02, delay: 0.05 });
  },
  bonk: () => {
    if (sample('impactWood_medium_000', { gain: 0.7 })) return void sample('impactPlate_light_000', { gain: 0.3, rate: 1.4, delay: 0.03 });
    tone(180, 80, { type: 'square', to: 90, gain: 0.12 });
  },
  land: () => sample('impactSoft_medium_000', { gain: 0.35 }) || tone(140, 90, { type: 'sine', to: 70, gain: 0.06 }),
  jump: () => sample('drop_002', { gain: 0.2, rate: 1.3 }) || tone(320, 140, { type: 'sine', to: 620, gain: 0.06 }),
  hit: () => sample('impactPunch_heavy_000', { gain: 0.8 }) || tone(150, 260, { type: 'sawtooth', to: 60, gain: 0.14 }),
  bonus: () => sample('confirmation_002', { gain: 0.45 }) || [660, 880, 1320].forEach((f, i) => tone(f, 140, { type: 'triangle', gain: 0.08, delay: i * 0.07 })),
  smash: () => sample('impactMetal_light_000', { gain: 0.55 }) || tone(220, 180, { type: 'square', to: 90, gain: 0.08 }),
  ready: () => sample('maximize_004', { gain: 0.4 }) || [520, 780].forEach((f, i) => tone(f, 160, { type: 'sine', gain: 0.08, delay: i * 0.1 })),
  boost: () => sample('switch_002', { gain: 0.5, rate: 0.8 }) || tone(300, 500, { type: 'sawtooth', to: 1200, gain: 0.06 }),
  stomp: () => {
    // The pop: a squishy thud and a little "plip".
    if (sample('impactSoft_heavy_000', { gain: 0.6 })) return void sample('pluck_002', { gain: 0.35, rate: 1.6, delay: 0.04 });
    tone(520, 90, { type: 'square', to: 200, gain: 0.08 });
    tone(880, 120, { type: 'triangle', gain: 0.06, delay: 0.06 });
  },
  pose: () => sample('confirmation_001', { gain: 0.45 }) || [784, 988, 1175].forEach((f, i) => tone(f, 220, { type: 'sine', gain: 0.07, delay: i * 0.06 })),
  close: () => sample('select_001', { gain: 0.35, rate: 1.3 }) || tone(1200, 180, { type: 'sine', to: 300, gain: 0.05 }),
  special: () => sample('confirmation_003', { gain: 0.5 }) || [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 200, { type: 'triangle', gain: 0.08, delay: i * 0.07 })),
  boss: () => sample('bong_001', { gain: 0.6, rate: 0.8 }) || [196, 185, 175].forEach((f, i) => tone(f, 260, { type: 'sawtooth', gain: 0.07, delay: i * 0.22 })),
  bossHit: () => {
    if (sample('impactMetal_light_000', { gain: 0.7, rate: 0.8 })) return void sample('glitch_001', { gain: 0.35, delay: 0.05 });
    tone(300, 300, { type: 'sawtooth', to: 80, gain: 0.1 });
  },
  chaser: () => sample('error_004', { gain: 0.35 }) || [220, 233].forEach((f, i) => tone(f, 180, { type: 'square', gain: 0.05, delay: i * 0.18 })),
  caught: () => {
    if (sample('impactPunch_medium_000', { gain: 0.8 })) return void sample('error_004', { gain: 0.45, rate: 0.7, delay: 0.1 });
    tone(160, 500, { type: 'sawtooth', to: 50, gain: 0.12 });
  },
  beam: () => {
    tone(200, 2600, { type: 'sine', to: 900, gain: 0.07 });
    tone(203, 2600, { type: 'sine', to: 905, gain: 0.05 });
  },
};
