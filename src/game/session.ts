/**
 * Sessions: the order of stages for a run. The full session is the 20-minute
 * workout: a warm-up, outdoor zones alternating with indoor rooms (shrunk by
 * the saucer's beam, out again through the pet door), a mini boss at the end
 * of every stage, the Bills as the finale, and a cool-down walk home.
 */
import { LIVING, RESIDENTIAL, STAGES, mirrored, rest, type Section, type StageDef } from './content';

const pick = (list: Section[], ids: string[]) => ids.map((id) => {
  const s = list.find((x) => x.id === id);
  if (!s) throw new Error(`no section ${id}`);
  return s;
});

// ---------------------------------------------------------------- warm-up / cool-down

const WARM_UP: Section[] = [
  {
    id: 'warm-up-1',
    title: 'WARM-UP · easy jog',
    beats: 48,
    pace: 0.6,
    build: (s) => {
      s.coins(0, 2, 14);
      s.coins(-1, 12, 10);
      s.coins(1, 24, 10);
      s.coins(0, 36, 14);
    },
  },
  {
    id: 'warm-up-2',
    beats: 48,
    pace: 0.7,
    build: (s) => {
      s.coins(0, 2, 10);
      s.ob('boxes', 0, 12);
      s.arcOver(0, 12);
      s.coins(1, 16, 8);
      s.ob('note', 1, 26);
      s.coins(1, 24, 4, { y: -0.3 });
      s.coins(-1, 30, 10);
      s.ob('bins', -1, 42);
      s.arcOver(-1, 42);
    },
  },
  {
    id: 'warm-up-3',
    title: 'Warmed up · picking up the pace',
    beats: 28,
    pace: 0.85,
    build: (s) => {
      s.coins(0, 2, 10);
      s.coins(-1, 8, 6);
      s.ob('boxes', 1, 12);
      s.coins(1, 14, 6);
      s.ob('note', 0, 20);
      s.coins(0, 18, 4, { y: -0.3 });
      s.ob('bins', -1, 24);
      s.arcOver(-1, 24);
    },
  },
];

export const COOL_DOWN: Section[] = [
  {
    id: 'cool-down',
    title: 'VICTORY LAP · easy breathing',
    beats: 44,
    build: (s) => {
      s.coins(0, 2, 16);
      s.coins(-1, 14, 10);
      s.coins(1, 26, 10);
      s.coins(0, 36, 10);
    },
  },
  {
    id: 'cool-down-walk',
    title: 'Nearly home',
    beats: 36,
    build: (s) => {
      s.coins(0, 2, 12);
      s.coins(-1, 16, 8);
      s.coins(1, 26, 8);
    },
  },
  {
    id: 'front-steps',
    title: 'Home sweet home',
    beats: 14,
    build: (s) => {
      s.chain(0, 4, ['stairs']);
      s.coins(0, 2, 4);
    },
  },
];

// ---------------------------------------------------------------- Downtown

export const DOWNTOWN: Section[] = [
  {
    id: 'dt-intro',
    beats: 12,
    build: (s) => {
      s.coins(0, 0, 10);
      s.ob('hydrant', 0, 7);
      s.arcOver(0, 7);
      s.coins(1, 4, 6);
    },
  },
  {
    id: 'billboards',
    title: '50% OFF* (*of nothing)',
    beats: 16,
    build: (s) => {
      s.ob('billboard', 0, 4);
      s.ob('billboard', 1, 4);
      s.coins(-1, 1, 6);
      s.coins(0, 3, 3, { y: -0.35 });
      s.ob('billboard', -1, 10);
      s.ob('billboard', 0, 10);
      s.coins(1, 8, 6);
      s.ob('hydrant', 1, 14);
    },
  },
  {
    id: 'rush-traffic',
    title: 'Oncoming traffic',
    beats: 18,
    build: (s) => {
      s.mover('car', 0, 3, -11);
      s.mover('bus', 1, 6, -8);
      s.coins(-1, 2, 6);
      s.mover('car', -1, 9, -11);
      s.mover('car', 0, 11, -10);
      s.coins(1, 10, 4);
      s.mover('van', 1, 14, -9);
      s.mover('car', -1, 15, -11);
      s.coins(0, 13, 6);
    },
  },
  {
    id: 'drones',
    title: 'Same-hour delivery',
    beats: 16,
    build: (s) => {
      // Drones at head height: duck. Then one low cart to jump.
      s.mover('drone', 0, 4, -8);
      s.mover('drone', 1, 4, -8);
      s.coins(-1, 2, 5);
      s.mover('drone', -1, 8, -9);
      s.mover('drone', 0, 8, -9);
      s.coins(1, 7, 4);
      s.mover('cart', 1, 12, -8);
      s.mover('drone', 0, 12, -8);
    },
  },
  {
    id: 'wifi-march',
    title: 'FREE WI-FI NOW',
    beats: 18,
    build: (s) => {
      // Step to the gap, or arms up to join the march and walk right through.
      s.ob('march', -1, 6);
      s.ob('march', 0, 6);
      s.coins(1, 2, 8);
      s.ob('march', 0, 14);
      s.ob('march', 1, 14);
      s.coins(-1, 10, 8);
    },
  },
  rest(6, 0),
  {
    id: 'scaffolding',
    title: 'Scaffolding',
    beats: 18,
    build: (s) => {
      // Up the stairs onto the scaffolding (run under it if you'd rather), bus on the right.
      s.chain(0, 2, ['stairs', 'scaffold', 2, 'scaffold']);
      s.special(0, 6.5, 3.5);
      s.chain(1, 3, ['ramp', 'van', 1.5, 'bus']);
      s.ob('zombie', -1, 6, { from: -1 });
      s.ob('hydrant', -1, 11);
      s.arcOver(-1, 11);
    },
  },
  {
    id: 'newsstands',
    title: 'Newsstand hop',
    beats: 16,
    build: (s) => {
      s.chain(-1, 2, ['newsstand', 3, 'newsstand', 3, 'newsstand']);
      s.ob('billboard', 0, 6);
      s.ob('billboard', 1, 6);
      s.coins(0, 4, 3, { y: -0.35 });
      s.ob('zombie', 1, 11, { from: 0 });
      s.coins(0, 9, 6);
    },
  },
  {
    id: 'dt-rush',
    title: 'Crosstown traffic',
    beats: 18,
    build: (s) => {
      s.ob('car', 0, 2);
      s.ob('car', -1, 6);
      s.coins(1, 1, 8);
      s.ob('zombie', 1, 8, { from: 0 });
      s.ob('march', -1, 12);
      s.ob('march', 0, 12);
      s.chain(1, 12, ['ramp', 'truck']);
      s.special(1, 14.5, 3.6);
    },
  },
  rest(6, 1),
  {
    id: 'dt-billboard-run',
    title: 'Ad canyon',
    beats: 16,
    build: (s) => {
      s.ob('billboard', -1, 2);
      s.ob('billboard', 0, 2);
      s.ob('billboard', 1, 2);
      s.coins(0, 1, 3, { y: -0.35 });
      s.chain(0, 6, ['rampHi', 'truck', 2.5, 'truck']);
      s.ob('hydrant', -1, 9);
      s.ob('hydrant', 1, 10);
      s.special(0, 9.6, 3.6);
    },
  },
];

// ---------------------------------------------------------------- Kitchen

export const KITCHEN: Section[] = [
  {
    id: 'k-intro',
    beats: 12,
    build: (s) => {
      s.coins(0, 0, 10);
      s.ob('spoon', 0, 7);
      s.arcOver(0, 7);
    },
  },
  {
    id: 'price-tags',
    title: 'Prices only go up',
    beats: 16,
    build: (s) => {
      // Each price tag is higher than the last: jump, jump.
      s.chain(0, 2, ['pricetag', 2, 'pricetagHi', 2.5, 'pricetagHi']);
      s.special(0, 5.6, 3.6);
      s.ob('coupon', -1, 5);
      s.ob('coupon', 1, 9);
      s.coins(-1, 7, 6);
    },
  },
  {
    id: 'orange-roll',
    title: 'Fruit bowl spill',
    beats: 16,
    build: (s) => {
      s.mover('orange', 0, 3, -6);
      s.mover('orange', -1, 5, -7);
      s.mover('orange', 1, 6, -6);
      s.coins(0, 5, 4);
      s.mover('orange', 0, 9, -8);
      s.mover('orange', 1, 9, -8);
      s.mover('toycar', -1, 12, -10);
      s.coins(1, 11, 5);
    },
  },
  {
    id: 'shrinkflation',
    title: 'Shrinkflation aisle',
    beats: 16,
    build: (s) => {
      s.ob('cereal', -1, 2);
      s.ob('cereal', 1, 5);
      s.ob('cereal', 0, 9);
      s.ob('spoon', -1, 9);
      s.coins(0, 1, 6);
      s.coins(-1, 11, 6);
      s.ob('cereal', 1, 13);
    },
  },
  rest(6, 0),
  {
    id: 'self-checkout',
    title: 'Unexpected item in running area',
    beats: 16,
    build: (s) => {
      s.ob('checkout', -1, 6);
      s.ob('checkout', 0, 6);
      s.coins(1, 2, 8);
      s.ob('spoon', 1, 11);
      s.arcOver(1, 11);
      s.ob('coupon', 0, 13);
      s.ob('coupon', -1, 13);
    },
  },
  {
    id: 'toaster',
    title: 'Toaster tower',
    beats: 16,
    build: (s) => {
      s.chain(1, 2, ['pricetag', 2, 'toaster']);
      s.special(1, 4.4, 3.6);
      s.ob('coupon', 0, 5);
      s.ob('cable', -1, 8);
      s.ob('cable', 0, 8);
      s.arcOver(0, 8);
      s.ob('cereal', -1, 12);
    },
  },
  rest(6, -1),
];

// ---------------------------------------------------------------- stages

const RES = (ids: string[]) => pick(RESIDENTIAL, ids);
const LIV = (ids: string[]) => pick(LIVING, ids);
const m = mirrored;

/**
 * A stage's second half: the same set pieces mirrored and in a rotated order
 * (it starts from the middle of the list), so it plays as a new run of the
 * place rather than a replay. Breathers stay where they fall.
 */
function remix(list: Section[], tag: string): Section[] {
  const half = Math.floor(list.length / 2);
  return [...list.slice(half), ...list.slice(0, half)].map((x) => m(x, `${x.id}~${tag}`));
}

const twice = (list: Section[]) => [...list, rest(8, 0), ...remix(list, 'r')];

const base = (id: string): StageDef => {
  const s = STAGES.find((x) => x.id === id);
  if (!s) throw new Error(id);
  return s;
};

const RESIDENTIAL_FULL: StageDef = {
  ...base('residential'),
  kicker: 'Outdoors · full size · visitors',
  sections: [...WARM_UP, ...twice(base('residential').sections)],
};

const LIVING_FULL: StageDef = {
  ...base('living'),
  kicker: 'Indoors · tiny · ads everywhere',
  sections: twice(base('living').sections),
};

const DOWNTOWN_STAGE: StageDef = {
  id: 'downtown',
  name: 'Downtown',
  setting: 'outdoor',
  env: 'downtown',
  kicker: 'Outdoors · full size · ads & crowds',
  sizeLabel: 'FULL SIZE',
  baseSpeed: 13,
  bpm: 124,
  runway: 30,
  sections: twice([...DOWNTOWN, ...RES(['bus-stop', 'zombies', 'fence-grind', 'carports', 'sidewalk'])]),
  boss: 'jumbotron',
  bossBeats: 110,
  specialName: 'Lost parcel',
  specialKind: 'parcel',
};

const KITCHEN_STAGE: StageDef = {
  id: 'kitchen',
  name: 'Kitchen',
  setting: 'indoor',
  env: 'kitchen',
  kicker: 'Indoors · tiny · inflation',
  sizeLabel: 'TINY · 1/30 SCALE',
  baseSpeed: 12.5,
  bpm: 124,
  runway: 30,
  sections: twice([...KITCHEN, ...LIV(['tightrope', 'book-stairs', 'pillow-fort', 'remote', 'cookie-wall', 'armrest', 'shelf-run'])]),
  boss: 'fridge',
  bossBeats: 110,
  specialName: 'Lost sock',
  specialKind: 'sock',
};

const HOME_STRETCH: StageDef = {
  id: 'home',
  name: 'Home Stretch',
  setting: 'outdoor',
  env: 'residential',
  dusk: true,
  kicker: 'Your own street · evening · the finale',
  sizeLabel: 'FULL SIZE',
  baseSpeed: 12.5,
  bpm: 126,
  runway: 30,
  sections: twice([
    ...RES(['out-the-door', 'hedge-tops', 'zombies', 'carports']).map((x, i) => (i % 2 ? m(x) : x)),
    rest(6, 0),
    ...RES(['cold-brew', 'moving-day', 'bus-stop', 'fence-grind', 'sidewalk', 'rush-hour']).map((x) => m(x)),
  ]),
  boss: 'bills',
  bossBeats: 110,
  after: COOL_DOWN,
  specialName: 'Lost parcel',
  specialKind: 'parcel',
};

export interface SessionDef {
  id: 'quick' | 'full';
  name: string;
  blurb: string;
  stages: StageDef[];
}

export const SESSIONS: Record<SessionDef['id'], SessionDef> = {
  quick: { id: 'quick', name: 'Quick run', blurb: 'Street + living room, about 6 minutes', stages: STAGES },
  full: {
    id: 'full',
    name: '20-minute session',
    blurb: 'Warm-up, five places, five bosses, cool-down',
    stages: [RESIDENTIAL_FULL, LIVING_FULL, DOWNTOWN_STAGE, KITCHEN_STAGE, HOME_STRETCH],
  },
};

/** How you get from one stage to the next. */
export type Transition = 'shrink' | 'grow' | 'walk';
export function transitionBetween(a: StageDef, b: StageDef): Transition {
  if (a.setting === 'outdoor' && b.setting === 'indoor') return 'shrink';
  if (a.setting === 'indoor' && b.setting === 'outdoor') return 'grow';
  return 'walk';
}

