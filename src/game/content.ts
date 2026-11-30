/**
 * Game content as data: obstacle kinds, chunks and the two first-build stages
 * (Residential Street outdoors, Living Room indoors). Adding an obstacle or a
 * chunk is a data change here; the renderer picks a mesh by `kind`.
 */

export type Lane = -1 | 0 | 1;

/**
 * low   — hurdle: jump over (or land on it if `ride`).
 * high  — overhead: crouch under.
 * block — wall: step to another lane (or jump onto it if `ride` and low enough).
 */
export type HitType = 'low' | 'high' | 'block';

export interface ObstacleKind {
  type: HitType;
  /** Depth along the track, m. */
  len: number;
  /** Top surface height (low/block), m. */
  top?: number;
  /** Bottom edge height (high), m. */
  bottom?: number;
  /** Can be stood on and ridden. */
  ride?: boolean;
  /** Bonus for riding it / the harder way. */
  bonus?: number;
  bonusLabel?: string;
  /** What the HUD calls it on a hit. */
  label: string;
}

export const KINDS = {
  // Residential Street — "Visitors"
  van: { type: 'block', len: 6.5, top: 1.45, ride: true, bonus: 250, bonusLabel: 'ROOF RIDE', label: 'Delivery van' },
  boxes: { type: 'low', len: 1.1, top: 0.75, label: 'Package pile' },
  bins: { type: 'low', len: 0.9, top: 0.95, label: 'Recycling bins' },
  note: { type: 'high', len: 0.35, bottom: 1.15, label: '"Sorry we missed you"' },
  salesman: { type: 'block', len: 0.8, top: 2.1, label: 'Door salesman' },
  // Living Room — "Ads"
  cable: { type: 'low', len: 0.5, top: 0.5, label: 'Charger cable' },
  popup: { type: 'high', len: 0.3, bottom: 1.1, label: 'Pop-up ad' },
  remote: { type: 'block', len: 6, top: 0.65, ride: true, bonus: 100, bonusLabel: 'REMOTE RIDE', label: 'TV remote' },
  mug: { type: 'block', len: 2.6, top: 3.2, label: 'Coffee mug' },
  book: { type: 'low', len: 1.6, top: 0.7, label: 'Paperback' },
} satisfies Record<string, ObstacleKind>;

export type KindId = keyof typeof KINDS;

export function kindOf(id: KindId): ObstacleKind {
  return KINDS[id];
}

export interface ChunkObstacle {
  kind: KindId;
  lane: Lane;
  z: number;
}

export interface ChunkCoin {
  lane: Lane;
  z: number;
  y?: number;
}

export interface Chunk {
  id: string;
  length: number;
  weight?: number;
  obstacles: ChunkObstacle[];
  coins: ChunkCoin[];
}

/** A line of coins; `arc` lifts the middle (for jump arcs), `y0` a base height (for roofs). */
export function coinLine(lane: Lane, z0: number, count: number, step = 2.2, arc = 0, y0 = 0): ChunkCoin[] {
  return Array.from({ length: count }, (_, i) => {
    const f = count > 1 ? i / (count - 1) : 0.5;
    return { lane, z: z0 + i * step, y: y0 + arc * Math.sin(Math.PI * f) };
  });
}

const ALL: Lane[] = [-1, 0, 1];
const across = (kind: KindId, z: number): ChunkObstacle[] => ALL.map((lane) => ({ kind, lane, z }));

/** Mirror a chunk left↔right so authored patterns come in both hands. */
function mirror(c: Chunk): Chunk {
  return {
    ...c,
    id: `${c.id}~m`,
    obstacles: c.obstacles.map((o) => ({ ...o, lane: -o.lane as Lane })),
    coins: c.coins.map((o) => ({ ...o, lane: -o.lane as Lane })),
  };
}

const withMirrors = (cs: Chunk[]) => cs.flatMap((c) => [c, mirror(c)]);

const RESIDENTIAL_CHUNKS: Chunk[] = withMirrors([
  {
    // Step around the van, or jump on the roof and ride it (+250).
    id: 'van',
    length: 16,
    weight: 3,
    obstacles: [{ kind: 'van', lane: 0, z: 4 }],
    coins: [...coinLine(0, 4.8, 3, 2.2, 0, 1.45), ...coinLine(-1, 0, 6, 2.4)],
  },
  {
    id: 'boxes-row',
    length: 12,
    obstacles: [
      { kind: 'boxes', lane: -1, z: 4 },
      { kind: 'boxes', lane: 0, z: 4 },
    ],
    coins: coinLine(0, 0.5, 5, 2, 1.6),
  },
  {
    id: 'bins-zig',
    length: 22,
    obstacles: [
      { kind: 'bins', lane: 1, z: 2 },
      { kind: 'bins', lane: -1, z: 10 },
      { kind: 'bins', lane: 0, z: 18 },
    ],
    coins: [...coinLine(0, 0, 4, 2), ...coinLine(1, 8, 4, 2)],
  },
  {
    // A giant "Sorry we missed you" note flutters across two lanes: crouch or step.
    id: 'note',
    length: 12,
    weight: 2,
    obstacles: [
      { kind: 'note', lane: 0, z: 5 },
      { kind: 'note', lane: 1, z: 5 },
    ],
    coins: coinLine(0, 1, 5, 2, 0, 0.4),
  },
  {
    // Salesman bursts out of the hedge into your lane.
    id: 'salesman',
    length: 14,
    weight: 2,
    obstacles: [{ kind: 'salesman', lane: 1, z: 6 }],
    coins: coinLine(1, -4, 4, 2.2),
  },
  {
    // Notes over the whole road: everyone crouches.
    id: 'note-wall',
    length: 12,
    obstacles: across('note', 5),
    coins: coinLine(-1, 0, 5, 2),
  },
  {
    id: 'van-boxes',
    length: 22,
    obstacles: [
      { kind: 'van', lane: -1, z: 2 },
      { kind: 'boxes', lane: 0, z: 12 },
      { kind: 'boxes', lane: 1, z: 12 },
    ],
    coins: [...coinLine(-1, 2.8, 3, 2.2, 0, 1.45), ...coinLine(0, 9, 4, 2, 1.6)],
  },
]);

const LIVING_CHUNKS: Chunk[] = withMirrors([
  {
    // Charger cable across the whole rug: jump.
    id: 'cable',
    length: 12,
    weight: 2,
    obstacles: across('cable', 6),
    coins: coinLine(0, 1.5, 5, 2.2, 1.5),
  },
  {
    // Pop-up ad over two lanes: crouch under, or step to the open lane.
    id: 'popup',
    length: 12,
    weight: 3,
    obstacles: [
      { kind: 'popup', lane: -1, z: 5 },
      { kind: 'popup', lane: 0, z: 5 },
    ],
    coins: coinLine(0, 1, 5, 2, 0, 0.1),
  },
  {
    // TV remote ledge: jump on and ride it (+100), caps on top.
    id: 'remote',
    length: 16,
    weight: 2,
    obstacles: [{ kind: 'remote', lane: 1, z: 4 }],
    coins: [...coinLine(1, 4.6, 3, 2.2, 0, 0.65), ...coinLine(0, 0, 6, 2.4)],
  },
  {
    id: 'mugs',
    length: 20,
    obstacles: [
      { kind: 'mug', lane: -1, z: 3 },
      { kind: 'mug', lane: 1, z: 13 },
    ],
    coins: [...coinLine(0, 0, 4, 2), ...coinLine(-1, 10, 4, 2)],
  },
  {
    id: 'books',
    length: 18,
    obstacles: [
      { kind: 'book', lane: 0, z: 3 },
      { kind: 'book', lane: 1, z: 3 },
      { kind: 'popup', lane: -1, z: 12 },
      { kind: 'popup', lane: 0, z: 12 },
    ],
    coins: coinLine(1, 8, 5, 2),
  },
  {
    // Ad wall over all three lanes.
    id: 'popup-wall',
    length: 12,
    obstacles: across('popup', 5),
    coins: coinLine(1, 0, 5, 2, 0, 0.1),
  },
]);

export type StageSetting = 'outdoor' | 'indoor';

export interface StageDef {
  id: string;
  name: string;
  setting: StageSetting;
  /** HUD size chip. */
  sizeLabel: string;
  /** Track length, m. */
  length: number;
  /** m/s at no effort. */
  baseSpeed: number;
  chunks: Chunk[];
  /** Clear track at the start, m (after a size switch: ≥ 2 s). */
  runway: number;
  /** Gap range between chunks, m. */
  gap: [number, number];
}

export const STAGES: StageDef[] = [
  {
    id: 'residential',
    name: 'Residential Street',
    setting: 'outdoor',
    sizeLabel: 'FULL SIZE',
    length: 620,
    baseSpeed: 12,
    chunks: RESIDENTIAL_CHUNKS,
    runway: 36,
    gap: [12, 20],
  },
  {
    id: 'living',
    name: 'Living Room',
    setting: 'indoor',
    sizeLabel: 'TINY · 1/30 SCALE',
    length: 620,
    baseSpeed: 12.5,
    chunks: LIVING_CHUNKS,
    runway: 32,
    gap: [11, 18],
  },
];

export interface PlacedObstacle {
  id: number;
  kind: KindId;
  lane: Lane;
  z: number;
  def: ObstacleKind;
  /** Runtime flags. */
  hit: boolean;
  cleared: boolean;
  smashed: boolean;
  ridden: boolean;
}

export interface PlacedCoin {
  id: number;
  lane: Lane;
  z: number;
  y: number;
  taken: boolean;
}

export interface Track {
  stage: StageDef;
  obstacles: PlacedObstacle[];
  coins: PlacedCoin[];
  chunkIds: string[];
}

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

/** Lays chunks along the stage: runway, weighted picks (no repeats in a row), clear finish. */
export function buildTrack(stage: StageDef, seed = 1): Track {
  const rand = rng(seed);
  const obstacles: PlacedObstacle[] = [];
  const coins: PlacedCoin[] = [];
  const chunkIds: string[] = [];
  let id = 1;
  let z = stage.runway;
  let lastBase = '';
  const end = stage.length - 45;
  while (true) {
    const fresh = stage.chunks.filter((c) => c.id.replace('~m', '') !== lastBase);
    const pool = fresh.length ? fresh : stage.chunks;
    const total = pool.reduce((s, c) => s + (c.weight ?? 1), 0);
    let r = rand() * total;
    let pick = pool[0];
    for (const c of pool) {
      r -= c.weight ?? 1;
      if (r <= 0) {
        pick = c;
        break;
      }
    }
    if (z + pick.length > end) break;
    for (const o of pick.obstacles) {
      obstacles.push({ id: id++, kind: o.kind, lane: o.lane, z: z + o.z, def: KINDS[o.kind], hit: false, cleared: false, smashed: false, ridden: false });
    }
    for (const c of pick.coins) coins.push({ id: id++, lane: c.lane, z: z + c.z, y: c.y ?? 0, taken: false });
    chunkIds.push(pick.id);
    lastBase = pick.id.replace('~m', '');
    z += pick.length + stage.gap[0] + rand() * (stage.gap[1] - stage.gap[0]);
  }
  obstacles.sort((a, b) => a.z - b.z);
  coins.sort((a, b) => a.z - b.z);
  return { stage, obstacles, coins, chunkIds };
}
