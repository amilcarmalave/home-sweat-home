/**
 * The pattern dealer: deals hand-made sections endlessly, matched to a rising
 * difficulty. Each section is rated automatically by building it and counting
 * what's in it (hazards and movers per beat, high routes), so adding a new
 * pattern needs no table. The endless director rotates places (outdoor zones
 * and shrunk-down rooms) and puts a boss at the end of every third place.
 */
import { KINDS, LIVING, RESIDENTIAL, mirrored, rest, type PowerKind, type BossKind, type EnvKind, type Lane, type Section, type SectionBuilder, type StageDef } from './content';
import { DOWNTOWN, KITCHEN } from './session';
import { ALIENS_IN, ALIENS_OUT, EXPERT_IN, EXPERT_OUT } from './patterns';

/** Small seeded PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Rated {
  section: Section;
  /** 1 easy … 3 hard, 4 expert. */
  tier: number;
  /** Has a sustained high route (a chain or convoy of platforms). */
  platform: boolean;
  /** Has things coming at you. */
  traffic: boolean;
  rest: boolean;
}

/** Build a section into a counter and rate it. */
export function rate(section: Section): Rated {
  let hazards = 0;
  let movers = 0;
  let platforms = 0;
  const count = (k: keyof typeof KINDS) => {
    const d = KINDS[k] as { ride?: boolean; ramp?: boolean; roof?: boolean };
    if (d.ride || d.ramp || d.roof) platforms++;
    else hazards++;
  };
  const b: SectionBuilder = {
    ob: (k) => count(k),
    mover: () => movers++,
    convoy: (_l, _b, items) => {
      platforms += items.filter((x) => typeof x !== 'number').length;
      movers += 0.5;
    },
    chain: (_l, beat, items) => {
      for (const it of items) if (typeof it !== 'number') count(it);
      return beat;
    },
    coins: () => {},
    arcOver: () => {},
    special: () => {},
    power: () => {},
    zone: () => {},
    moment: () => {},
  };
  section.build(b);
  const perBeat = (hazards + movers * 1.6) / Math.max(1, section.beats);
  const tier = section.expert ? 4 : perBeat < 0.28 ? 1 : perBeat < 0.5 ? 2 : 3;
  return { section, tier, platform: platforms >= 3, traffic: movers > 0, rest: section.id.startsWith('breather') };
}

interface Place {
  env: EnvKind;
  name: string;
  setting: 'outdoor' | 'indoor';
  kicker: string;
  boss: BossKind;
  baseSpeed: number;
  /** Seconds at base speed. */
  seconds: number;
  own: Section[];
  shared: Section[];
  /** The invasion and the expert tier for this kind of place. */
  aliens: Section[];
  expert: Section[];
  openers: string[];
  specialName: string;
  specialKind: 'parcel' | 'sock';
}

const ROTATION: Place[] = [
  {
    env: 'residential', name: 'Residential Street', setting: 'outdoor', kicker: 'Outdoors · full size · visitors', boss: 'salesman',
    baseSpeed: 12, seconds: 85, own: RESIDENTIAL, shared: DOWNTOWN, aliens: ALIENS_OUT, expert: EXPERT_OUT, openers: ['out-the-door'], specialName: 'Lost parcel', specialKind: 'parcel',
  },
  {
    env: 'living', name: 'Living Room', setting: 'indoor', kicker: 'Indoors · tiny · ads everywhere', boss: 'tv',
    baseSpeed: 12.5, seconds: 60, own: LIVING, shared: KITCHEN, aliens: ALIENS_IN, expert: EXPERT_IN, openers: ['floor-level'], specialName: 'Lost sock', specialKind: 'sock',
  },
  {
    env: 'downtown', name: 'Downtown', setting: 'outdoor', kicker: 'Outdoors · full size · ads & crowds', boss: 'jumbotron',
    baseSpeed: 13, seconds: 85, own: DOWNTOWN, shared: RESIDENTIAL, aliens: ALIENS_OUT, expert: EXPERT_OUT, openers: ['dt-intro'], specialName: 'Lost parcel', specialKind: 'parcel',
  },
  {
    env: 'kitchen', name: 'Kitchen', setting: 'indoor', kicker: 'Indoors · tiny · inflation', boss: 'fridge',
    baseSpeed: 12.5, seconds: 60, own: KITCHEN, shared: LIVING, aliens: ALIENS_IN, expert: EXPERT_IN, openers: ['k-intro'], specialName: 'Lost sock', specialKind: 'sock',
  },
];

const ratedCache = new Map<Section, Rated>();
const rated = (s: Section) => {
  if (!ratedCache.has(s)) ratedCache.set(s, rate(s));
  return ratedCache.get(s)!;
};

/** A one-pattern place for practising (or checking) a section by id. */
export function patternStage(id: string): StageDef | null {
  for (const place of ROTATION) {
    const sec = [...place.own, ...place.aliens, ...place.expert].find((s) => s.id === id);
    if (sec) {
      const base = dealPlace(ROTATION.indexOf(place));
      return { ...base, id: `practice-${id}`, sections: [rest(6, 0), sec, rest(8, 0)], boss: null, bossBeats: 0 };
    }
  }
  return null;
}

/** Difficulty 0..1 for the n-th place of an endless run (maxes out around the ninth place, ~10 min). */
export const difficultyAt = (n: number) => Math.min(1, n / 8);

/** Deal one place: an opener, then patterns matched to the difficulty, breathers that shrink as it rises. */
export function dealPlace(n: number, seed = 1): StageDef {
  const place = ROTATION[n % ROTATION.length];
  const rand = rng(seed * 7919 + n * 104729);
  const diff = difficultyAt(n);
  // Target tier climbs from 1 to 3.6: expert patterns start turning up past ~60 %.
  const target = 1 + diff * 2.6;
  const beatsWanted = place.seconds * 2;
  const pool = [
    ...place.own.map((s) => ({ s, w: 1 })),
    ...place.shared.map((s) => ({ s, w: 0.35 })),
    // The invasion grows through the run.
    ...place.aliens.map((s) => ({ s, w: 0.5 + diff * 1.2 })),
    ...(diff >= 0.55 ? place.expert.map((s) => ({ s, w: 1.4 })) : []),
  ].filter(
    (x) => !rated(x.s).rest && !place.openers.includes(x.s.id) && !x.s.id.endsWith('-intro') && !['out-the-door', 'floor-level'].includes(x.s.id),
  );
  const opener = place.own.find((s) => place.openers.includes(s.id)) ?? place.own[0];
  const sections: Section[] = [opener];
  let beats = opener.beats;
  const recent: string[] = [];
  let sinceRest = 0;
  let hadPlatform = false;
  let k = 0;
  while (beats < beatsWanted) {
    const needPlatform = !hadPlatform && beats > beatsWanted * 0.4;
    const weights = pool.map(({ s, w }) => {
      const r = rated(s);
      if (recent.includes(s.id)) return 0;
      if (needPlatform && !r.platform) return 0;
      // Close to the target tier; traffic and platforms get a nudge (they're the core).
      return w / (1 + Math.abs(r.tier - target) * 1.8) * (r.traffic ? 1.3 : 1) * (r.platform ? 1.3 : 1);
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let r = rand() * total;
    let pick = pool[0].s;
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        pick = pool[i].s;
        break;
      }
    }
    hadPlatform ||= rated(pick).platform;
    recent.push(pick.id);
    if (recent.length > 5) recent.shift();
    const sec = rand() < 0.5 ? mirrored(pick, `${pick.id}~${n}-${k++}`) : { ...pick, id: `${pick.id}~${n}-${k++}` };
    sections.push(sec);
    beats += sec.beats;
    // Breathers: every 2 patterns early on, every 3 later, and shorter as it gets harder.
    // Some breathers carry a power-up.
    if (++sinceRest >= (diff < 0.5 ? 2 : 3)) {
      sinceRest = 0;
      const lane = ([-1, 0, 1] as Lane[])[(rand() * 3) | 0];
      const b = Math.round(8 - diff * 4);
      const r = rest(b, lane);
      const pool: PowerKind[] = place.setting === 'outdoor' ? ['umbrella', 'cart', 'magnet', 'suit', 'mallet'] : ['plane', 'umbrella', 'magnet', 'suit', 'mallet'];
      const kind = rand() < 0.55 ? pool[(rand() * pool.length) | 0] : null;
      sections.push(kind ? { ...r, id: `${r.id}-${kind}-${k}`, build: (s) => (r.build(s), s.power(-lane as Lane, b / 2, kind)) } : r);
      beats += b;
    }
  }
  const bossHere = n % 3 === 2;
  // Every fourth boss, the Bills come for you instead (on a street).
  const bills = bossHere && place.setting === 'outdoor' && (n + 1) % 12 === 0;
  return {
    id: `${place.env}-${n}`,
    name: place.name,
    setting: place.setting,
    env: place.env,
    kicker: bossHere ? `${place.kicker} · boss ahead` : place.kicker,
    sizeLabel: place.setting === 'outdoor' ? 'FULL SIZE' : 'TINY · 1/30 SCALE',
    baseSpeed: place.baseSpeed,
    bpm: 120,
    runway: n === 0 ? 36 : 30,
    sections,
    boss: bossHere ? (bills ? 'bills' : place.boss) : null,
    bossBeats: bossHere ? 110 : 0,
    specialName: place.specialName,
    specialKind: place.specialKind,
  };
}
