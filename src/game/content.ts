/**
 * Game content as data: obstacle kinds, and the two first-build stages as
 * hand-designed sections placed on the music's beat grid. Each section builds
 * up and is followed by a breather; each stage ends in a mini boss
 * (see boss.ts). Adding a set piece is a data change here plus a mesh in
 * props.ts.
 */

export type Lane = -1 | 0 | 1;

/**
 * low   — hurdle: jump over (or stand on it if `ride`).
 * high  — overhead: crouch (dive) under.
 * block — wall: step to another lane (or jump onto it if `ride`, stomp it if `stomp`).
 */
export type HitType = 'low' | 'high' | 'block';

/** How a set piece moves into its lane as you approach (fully in place ≥ 1.5 s before you arrive). */
export type Entrance = 'hedge' | 'drift' | 'yard';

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
  /** A vehicle: faces you and gets headlights when it drives at you. */
  vehicle?: boolean;
  /** Rolls as it moves (carts, bins, oranges). */
  rolls?: boolean;
  /** Launches you upward at this speed when you land on it (trampolines). */
  spring?: number;
  /** Crouch-slide through it to smash it (the Bills' envelope piles). Jumping it also works. */
  slide?: boolean;
  /** One of the invaders: counts toward "aliens popped"; says something when popped. */
  alien?: boolean;
  quips?: string[];
  /** Slide under it and it topples (the trench-coat stack). Points. */
  topple?: number;
  /** A tractor beam: dodge it, or with the umbrella, arms up to bounce it back. */
  reflect?: boolean;
  /** A neighbour being abducted: run through the beam to pull them out. */
  rescue?: boolean;
  /** Slopes from the floor (its base) up to `top` along its length: run up it, never a hit. */
  ramp?: boolean;
  /** Up in the air (carport, shelf): stand on top or run underneath, never a hit. */
  roof?: boolean;
  /** A rail you grind along (fences, the cable tightrope). */
  grind?: boolean;
  /** Bonus for riding it / the harder way. */
  bonus?: number;
  bonusLabel?: string;
  /** Land on it from above: bounce, knock it over, bonus. */
  stomp?: { points: number; label: string };
  /** Arms up (the boost action) while it's ahead clears it. */
  /** `prompt` is the goal; the HUD adds the control (Shift / tap / arms up). */
  pose?: { points: number; label: string; prompt: string };
  /** Flies at you across every lane: hold the arm shield to block it. Jumping won't clear it. */
  shield?: boolean;
  /** Punch it to smash it (cardboard, cards). Running into it unpunched is a hit. */
  punch?: boolean;
  enter?: Entrance;
  /** Short slow-motion when you come off it after a ride. */
  slowmo?: boolean;
  /** Speech bubble shown as you approach. */
  bubble?: string[];
  /** Word shown when you clear it the intended way. */
  clearWord?: string;
  /** What the HUD calls it on a hit. */
  label: string;
}

export const KINDS = {
  // ----- Residential Street: "Visitors" -----
  van: { type: 'block', vehicle: true, len: 6.5, top: 1.45, ride: true, bonus: 250, bonusLabel: 'ROOF RIDE', slowmo: true, label: 'Double-parked van' },
  car: { type: 'block', vehicle: true, len: 4.2, top: 1.1, ride: true, bonus: 60, bonusLabel: 'HOOD HOP', label: 'Parked hatchback' },
  boxes: { type: 'low', len: 1.1, top: 0.75, label: 'Package pile', clearWord: 'HOP' },
  bins: { type: 'low', len: 0.9, top: 0.95, label: 'Recycling bins' },
  note: { type: 'high', len: 0.35, bottom: 1.15, label: '"Sorry we missed you"' },
  salesman: {
    type: 'block', len: 0.8, top: 2.1, enter: 'hedge', label: 'Door salesman',
    bubble: ['Got a minute for gutters?', 'Is the homeowner home?', 'Limited-time roof deal!'],
  },
  evangelist: {
    type: 'block', len: 0.8, top: 2.0, label: 'Cold Brew evangelist',
    pose: { points: 150, label: "NO THANKS, I'M DECAF", prompt: 'Decline the pamphlet' },
    bubble: ['Have you heard the Good Brew?', 'Cold Brew saves!', 'Just one pamphlet!'],
  },
  zombie: {
    type: 'block', len: 0.7, top: 1.55, enter: 'drift', label: 'Phone zombie',
    stomp: { points: 120, label: 'HEADS UP!' },
    bubble: ['…', 'lol', 'one sec', 'brb'],
  },
  dog: { type: 'low', len: 0.9, top: 0.6, enter: 'yard', label: 'Very excited dog', clearWord: 'GOOD DOG', bubble: ['WOOF!', 'ARF!', 'BALL?'] },
  sprinkler: { type: 'high', len: 0.6, bottom: 1.0, label: 'Lawn sprinkler', clearWord: 'STAYED DRY' },
  brochure: { type: 'low', len: 0.7, top: 0.55, label: 'Brochure stack' },
  // Platforms, ramps and rails: the second and third height (≈ 1.45 m and 2.9 m).
  bus: { type: 'block', vehicle: true, len: 12, top: 2.9, ride: true, bonus: 300, bonusLabel: 'TOP DECK', label: 'City bus' },
  truck: { type: 'block', vehicle: true, len: 7.5, top: 2.9, ride: true, bonus: 120, bonusLabel: 'MOVING DAY', label: 'Box truck' },
  ramp: { type: 'block', len: 7, top: 1.45, ramp: true, label: 'Plank ramp' },
  rampHi: { type: 'block', len: 10, top: 2.9, ramp: true, label: 'Loading ramp' },
  stairs: { type: 'block', len: 6, top: 2.9, ramp: true, label: 'Porch stairs' },
  carport: { type: 'block', len: 9, top: 2.9, roof: true, ride: true, bonus: 120, bonusLabel: 'CARPORT ROOF', label: 'Carport' },
  hedgeTop: { type: 'block', len: 8, top: 1.25, ride: true, bonus: 60, bonusLabel: 'HEDGE HOP', label: 'Hedge' },
  fence: { type: 'low', len: 14, top: 1.0, ride: true, grind: true, label: 'Picket fence' },
  ac: { type: 'low', len: 1.2, top: 0.7, label: 'Rooftop AC unit' },
  // ----- Living Room: "Ads" -----
  cable: { type: 'low', len: 0.5, top: 0.5, label: 'Charger cable', clearWord: 'HURDLE' },
  popup: { type: 'high', len: 0.3, bottom: 1.1, label: 'Pop-up ad', clearWord: 'AD BLOCKED' },
  remote: { type: 'block', len: 6, top: 0.65, ride: true, bonus: 100, bonusLabel: 'REMOTE RIDE', slowmo: true, label: 'TV remote' },
  mug: { type: 'block', len: 2.6, top: 3.2, label: 'Coffee mug' },
  book: { type: 'low', len: 1.6, top: 0.7, ride: true, bonus: 40, bonusLabel: 'BOOKWORM', label: 'Paperback' },
  bookstack: { type: 'block', len: 1.8, top: 1.45, ride: true, bonus: 120, bonusLabel: 'TOP SHELF', label: 'Stack of books' },
  pillow: { type: 'block', len: 6, top: 1.45, ramp: true, label: 'Throw pillow' },
  footstool: { type: 'block', len: 6, top: 2.9, ride: true, bonus: 150, bonusLabel: 'FOOTSTOOL', label: 'Footstool' },
  armrest: { type: 'block', len: 14, top: 2.9, ride: true, bonus: 200, bonusLabel: 'ALONG THE ARMREST', label: 'Sofa armrest' },
  shelf: { type: 'block', len: 8, top: 2.9, roof: true, ride: true, bonus: 100, bonusLabel: 'SHELF RUN', label: 'Low shelf' },
  tightrope: { type: 'low', len: 10, top: 1.45, ride: true, grind: true, label: 'Charger-cable tightrope' },
  // Big platforms: whole roofs and shelf tops (three lanes wide, 5.8 m up). Jump off the end and glide.
  roofTop: { type: 'block', len: 20, top: 5.8, ride: true, bonus: 200, bonusLabel: 'ROOFTOPS', label: 'Rooftop' },
  shelfTop: { type: 'block', len: 20, top: 5.8, ride: true, bonus: 200, bonusLabel: 'TOP SHELF', label: 'Bookshelf' },
  chimney: { type: 'block', len: 1.2, top: 1.7, label: 'Chimney' },
  // Things you shield against or punch through.
  net: { type: 'block', len: 0.4, top: 2.4, shield: true, label: 'Grabber net' },
  dart: { type: 'block', len: 0.5, top: 2.4, shield: true, label: 'Foam dart' },
  contract: { type: 'block', len: 0.3, top: 2.4, shield: true, label: 'Contract' },
  decoy: { type: 'block', len: 0.5, top: 2.1, punch: true, label: 'Cardboard Grabber', bubble: ['I AM A REAL HUMAN', 'HELLO NEIGHBOUR', 'NOT A DECOY'] },
  cardwall: { type: 'block', len: 0.6, top: 2.2, punch: true, label: 'House of cards' },
  // ----- Downtown: "Ads & crowds" -----
  billboard: { type: 'high', len: 0.4, bottom: 1.15, label: 'Swinging billboard', clearWord: 'DUCKED THE DEAL' },
  march: {
    type: 'block', len: 0.8, top: 2.0, label: 'Free Wi-Fi march',
    pose: { points: 150, label: 'JOINED THE MARCH', prompt: 'Join the march' },
    bubble: ['FREE WI-FI NOW!', 'WHAT DO WE WANT?', 'FIVE BARS!', 'WHEN DO WE WANT IT?'],
  },
  hydrant: { type: 'low', len: 0.6, top: 0.8, label: 'Fire hydrant' },
  scaffold: { type: 'block', len: 10, top: 2.9, roof: true, ride: true, bonus: 120, bonusLabel: 'SCAFFOLD RUN', label: 'Scaffolding' },
  newsstand: { type: 'block', len: 2.5, top: 1.45, ride: true, bonus: 60, bonusLabel: 'NEWSSTAND', label: 'Newsstand' },
  // ----- Kitchen: "Inflation" -----
  pricetag: { type: 'block', len: 4, top: 1.45, ride: true, bonus: 80, bonusLabel: 'PRICE CHECK', label: 'Price tag' },
  pricetagHi: { type: 'block', len: 4, top: 2.9, ride: true, bonus: 150, bonusLabel: 'PRICE HIKE', label: 'Price tag' },
  cereal: { type: 'block', len: 2.2, top: 3.4, label: 'Shrinkflation cereal', bubble: ['NOW 30% AIR!', 'SAME BOX!', 'NEW SMALLER TASTE!'] },
  spoon: { type: 'low', len: 1.6, top: 0.45, label: 'Giant spoon', clearWord: 'HOP' },
  checkout: {
    type: 'block', len: 1.0, top: 2.2, label: 'Self-checkout',
    pose: { points: 150, label: 'ITEM REMOVED', prompt: 'Remove the unexpected item' },
    bubble: ['UNEXPECTED ITEM', 'IN RUNNING AREA', 'PLEASE WAIT FOR ASSISTANCE'],
  },
  toaster: { type: 'block', len: 3, top: 2.9, ride: true, bonus: 150, bonusLabel: 'TOASTY', label: 'Toaster' },
  coupon: { type: 'high', len: 0.3, bottom: 1.1, label: 'Coupon', clearWord: 'CLIPPED' },
  // ----- Things that come at you (placed with mover(): they arrive on the beat) -----
  cart: { type: 'low', rolls: true, len: 1.3, top: 1.0, label: 'Runaway shopping cart', clearWord: 'CART JUMPED' },
  rollbin: { type: 'low', rolls: true, len: 0.9, top: 0.95, label: 'Rolling bin' },
  drone: { type: 'high', len: 0.8, bottom: 1.15, label: 'Delivery drone', clearWord: 'DUCKED THE DRONE' },
  toycar: { type: 'low', len: 1.4, top: 0.6, label: 'Wind-up toy car' },
  orange: { type: 'low', rolls: true, len: 0.9, top: 0.85, label: 'Rolling orange' },
  rccar: { type: 'low', len: 1.6, top: 0.55, label: 'RC car', clearWord: 'HOPPED IT' },
  // ----- The invasion -----
  grabber: {
    type: 'block', len: 0.7, top: 1.5, alien: true, label: 'Grabber',
    stomp: { points: 200, label: 'POP!' },
    bubble: ['Hello, fellow human', 'Nice weather, earthling', 'I am Dave. A normal Dave.', 'Have you tried our free Wi-Fi?'],
    quips: ['Ow, my third knee!', 'Tell the Mothership I tried', 'Rude!', 'I was promised snacks', 'Not the antennae!', 'This planet is mean'],
  },
  grabstack: {
    type: 'high', len: 0.8, bottom: 1.15, alien: true, topple: 250, label: 'Three Grabbers in a trench coat',
    bubble: ['We are one tall man', 'Just one guy here', 'Normal human height'],
    quips: ['Timber!', 'I told you I should be the bottom', 'Our disguise!'],
  },
  beam: { type: 'block', len: 2.0, top: 4.5, alien: true, reflect: true, label: 'Tractor beam', clearWord: 'NOT TODAY' },
  abductee: { type: 'block', len: 1.2, top: 3.5, rescue: true, label: 'Neighbour', bubble: ['HELP!', 'Not again!', 'My casserole is in the oven!', 'Put me DOWN'] },
  scout: {
    type: 'block', len: 1.4, top: 0.95, alien: true, label: 'Scout on a toy car',
    stomp: { points: 150, label: 'POP!' },
    quips: ['Abort! Abort!', 'Tiny human attacks!', 'Mommy ship!'],
  },
  // ----- The high road -----
  gantry: { type: 'high', len: 0.6, bottom: 1.2, label: 'Overhead sign', clearWord: 'HEADS DOWN' },
  trampoline: { type: 'low', len: 2.4, top: 0.35, ride: true, spring: 15.5, label: 'Backyard trampoline' },
  traincar: { type: 'block', len: 5, top: 1.45, ride: true, bonus: 60, bonusLabel: 'ALL ABOARD', label: 'Toy train' },
  engine: { type: 'block', len: 4, top: 1.9, ride: true, bonus: 100, bonusLabel: 'ENGINE ROOM', label: 'Toy locomotive' },
  // ----- Boss pieces -----
  jumbotruck: { type: 'block', vehicle: true, len: 12, top: 2.9, ride: true, label: 'The Jumbotron truck' },
  envpile: { type: 'block', len: 1.4, top: 1.0, slide: true, label: 'Envelope pile' },
  // ----- Boss projectiles -----
  icewall: { type: 'block', len: 0.6, top: 2.6, label: 'Ice wall' },
  icecube: { type: 'low', len: 0.6, top: 0.6, label: 'Ice cube' },
  frost: { type: 'high', len: 0.3, bottom: 1.05, label: 'Frost bar' },
  latefee: { type: 'block', len: 0.4, top: 2.6, label: 'Late fee' },
  envelope: { type: 'low', len: 0.4, top: 0.55, label: 'Envelope' },
  invoice: { type: 'high', len: 0.3, bottom: 1.05, label: 'Invoice' },
  // ----- Smart TV boss projectiles -----
  trailer: { type: 'block', len: 0.4, top: 2.6, label: 'Autoplay trailer' },
  loadbar: { type: 'low', len: 0.4, top: 0.55, label: 'Loading bar' },
  subtitle: { type: 'high', len: 0.3, bottom: 1.05, label: 'Subtitles' },
} satisfies Record<string, ObstacleKind>;

export type KindId = keyof typeof KINDS;

export function kindOf(id: KindId): ObstacleKind {
  return KINDS[id];
}

export type SpecialKind = 'parcel' | 'sock';

/** Power-ups of our own: umbrella glide, cart ride, coupon magnet, agent suit, paper airplane. */
export type PowerKind = 'umbrella' | 'cart' | 'magnet' | 'suit' | 'plane' | 'mallet' | 'gloves';

/** Power-ups you switch on by copying a move: the paper plane (arms out), boxing gloves (punch), the agent suit (arms up). */
export const MIMIC: Partial<Record<PowerKind, Pose | 'punch'>> = { plane: 'out', gloves: 'punch', suit: 'up' };

export interface PlacedPower {
  id: number;
  lane: Lane;
  z: number;
  y: number;
  taken: boolean;
  kind: PowerKind;
}

/** A body pose a gate asks for: arms up, arms out, the arm shield, or a crouch. */
export type Pose = 'up' | 'out' | 'shield' | 'crouch';

/**
 * Moments ask for a different move than dodging, always at full running speed:
 * pose    — a wall across the road with a cut-out: strike its pose to go through.
 * pursuit — something chases you: run in place hard (sprint) to stay ahead.
 * lava    — the floor is lava: one lane is safe at a time, and it moves on the beat.
 * dance   — moves on the floor, one per beat: hit them on the beat.
 * choice  — two signs over the side lanes: the lane you're in answers.
 */
export type MomentKind = 'pose' | 'pursuit' | 'lava' | 'dance' | 'choice';

export type MomentWho = 'laser' | 'hedge' | 'cardboard' | 'blanket' | 'tv' | 'mower' | 'cat';

export interface MomentDef {
  kind: MomentKind;
  /** pursuit / lava: beats it lasts. */
  amount?: number;
  /** What it is (decides how it looks and what the radio says). */
  who?: MomentWho;
  /** pose: the pose that fits through. */
  pose?: Pose;
  /** pose: the word you get for fitting through. */
  label?: string;
  /** dance: one move per beat. L R lanes, J jump, C crouch, P punch, U arms up, O arms out, S shield, . rest. */
  steps?: string;
  /** lava: beats per step (default 2). */
  rate?: number;
  /** choice: its id (the story's replies key off it) and the left and right signs. */
  id?: string;
  left?: string;
  right?: string;
}

export interface PlacedMoment extends MomentDef {
  id?: string;
  z: number;
  /** Where it ends (pursuit, lava, dance); = z for the others. */
  end: number;
  /** lava: the safe lane for each step. */
  lanes?: Lane[];
  /** dance: hit (true) or missed (false), per step, as you go. */
  results?: boolean[];
}

export interface SectionBuilder {
  /** A moment (see MomentKind) starting on a beat. */
  moment(beat: number, m: MomentDef): void;
  /** Place an obstacle at a beat (its near edge reaches you on that beat). `y` raises it onto a platform. */
  ob(kind: KindId, lane: Lane, beat: number, opts?: { from?: Lane; len?: number; y?: number }): void;
  /**
   * Something moving along the lane at `vz` m/s (negative = coming at you). It is timed so
   * it reaches the runner exactly on `beat`, whatever their speed, and it is announced
   * (headlights, horn, lane chevrons) about 1.6 s before it arrives.
   */
  mover(kind: KindId, lane: Lane, beat: number, vz: number): void;
  /**
   * A moving platform: pieces (kinds, or numbers for gaps in metres) end to end in one lane,
   * all travelling at `vz` (positive = your way, slower than you: you catch it and run along
   * it). Its rear meets you on `beat`. Coins ride along on top; `attach` puts things on the
   * roofs (AC units, signs) at metres from the rear.
   */
  convoy(lane: Lane, beat: number, items: (KindId | number)[], vz: number, attach?: { kind: KindId; at: number }[]): void;
  /**
   * Pieces end to end in one lane from `beat`: kinds, or numbers for gaps in metres.
   * Puts coins along the top of every platform, ramp and rail. Returns the end beat.
   */
  chain(lane: Lane, beat: number, items: (KindId | number)[], opts?: { coins?: boolean; y?: number }): number;
  /** Coins every `step` beats; `arc` lifts the middle (jump arcs), `y` raises them (roofs). */
  coins(lane: Lane, beat: number, count: number, opts?: { step?: number; arc?: number; y?: number }): void;
  /** Five coins in a jump arc centred on `beat`. */
  arcOver(lane: Lane, beat: number, y?: number): void;
  /** A rare collectible. */
  special(lane: Lane, beat: number, y?: number): void;
  /** A power-up. */
  power(lane: Lane, beat: number, kind: PowerKind, y?: number): void;
  /** Visual-only route marking (the sidewalk along the road). */
  zone(lane: Lane, fromBeat: number, toBeat: number, kind: 'sidewalk'): void;
}

export interface Section {
  id: string;
  /** Shown as a small banner when the section starts (set pieces only). */
  title?: string;
  beats: number;
  /** Speed multiplier while in this section (warm-up < 1, cool-down well below). */
  pace?: number;
  /** Expert tier: a move every half second. Dealt only late in a run. */
  expert?: boolean;
  /** A recovery jog: the speed may drop to `pace` here (normally it never drops). */
  breather?: boolean;
  build(s: SectionBuilder): void;
}

export type StageSetting = 'outdoor' | 'indoor';
export type BossKind = 'salesman' | 'tv' | 'jumbotron' | 'fridge' | 'bills';

/** Who's talking on the Agency radio. */
export type Speaker = 'monday' | 'friday' | 'you' | 'alien';

export interface RadioLine {
  who: Speaker;
  text: string;
}

/** A story chapter riding on a stage: its goal, its radio script and its moments. */
export interface Chapter {
  n: number;
  title: string;
  goal: { kind: 'pop' | 'rescue'; target: number; label: string };
  intro: RadioLine[];
  /** Lines when a given section starts (by section id). */
  onSection?: Record<string, RadioLine[]>;
  bossIntro: RadioLine[];
  bossWin: RadioLine[];
  outro: RadioLine[];
  /** The Agency van pulls up beside you at the start. */
  van?: boolean;
  /** A saucer crosses the sky at the start. */
  flyover?: boolean;
  /** The Mothership hangs over the end of the street. */
  mothership?: boolean;
  /** The boss's mask comes off when you beat it. */
  reveal?: boolean;
  /** Lines for the moments and moves. */
  moments?: Partial<Record<MomentLine, RadioLine[]>>;
  /** Replies to a choice, by its id: [left, neither, right]. */
  choices?: Record<string, [RadioLine[], RadioLine[], RadioLine[]]>;
}

export type MomentLine = 'poseOk' | 'poseFail' | 'chase' | 'chaseClose' | 'chaseEscaped' | 'lava' | 'lavaBurn' | 'lavaDone' | 'dance' | 'danceDone' | 'glide' | 'blocked' | 'punch' | 'mimic';

/** Which scenery to build. */
export type EnvKind = 'residential' | 'downtown' | 'living' | 'kitchen';

export interface StageDef {
  id: string;
  name: string;
  setting: StageSetting;
  /** Scenery; defaults by setting (residential / living). */
  env?: EnvKind;
  /** Low evening sun and street lights on. */
  dusk?: boolean;
  /** Banner kicker shown with the stage name. */
  kicker?: string;
  /** Story mode: the chapter this stage plays. */
  chapter?: Chapter;
  /** Later story waves: the boss takes this many extra hits. */
  bossExtraHp?: number;
  /** HUD size chip. */
  sizeLabel: string;
  /** m/s at no effort. */
  baseSpeed: number;
  /** Music tempo at base speed; one beat = baseSpeed × 60 / bpm metres. */
  bpm: number;
  /** Clear track at the start, m (after a size switch: ≥ 2 s). */
  runway: number;
  sections: Section[];
  boss: BossKind | null;
  /** Length of the boss arena in beats. */
  bossBeats: number;
  /** Sections after the boss (the cool-down). */
  after?: Section[];
  /** Name of the rare collectible on this stage. */
  specialName: string;
  specialKind: SpecialKind;
}

export const beatLen = (s: StageDef) => (s.baseSpeed * 60) / s.bpm;

/** The same section with left and right swapped: a remix that reads as new. */
export function mirrored(sec: Section, id = `${sec.id}~m`): Section {
  const flip = (l: Lane) => -l as Lane;
  return {
    ...sec,
    id,
    build: (s) =>
      sec.build({
        ob: (kind, lane, beat, opts) => s.ob(kind, flip(lane), beat, opts && { ...opts, from: opts.from === undefined ? undefined : flip(opts.from) }),
        chain: (lane, beat, items, opts) => s.chain(flip(lane), beat, items, opts),
        mover: (kind, lane, beat, vz) => s.mover(kind, flip(lane), beat, vz),
        convoy: (lane, beat, items, vz, attach) => s.convoy(flip(lane), beat, items, vz, attach),
        coins: (lane, beat, count, opts) => s.coins(flip(lane), beat, count, opts),
        arcOver: (lane, beat, y) => s.arcOver(flip(lane), beat, y),
        special: (lane, beat, y) => s.special(flip(lane), beat, y),
        power: (lane, beat, kind, y) => s.power(flip(lane), beat, kind, y),
        zone: (lane, a, b, kind) => s.zone(flip(lane), a, b, kind),
        moment: (beat, m) => s.moment(beat, m),
      }),
  };
}

export const rest = (beats: number, coinLane: Lane = 0): Section => ({
  id: `breather-${beats}`,
  beats,
  build: (s) => s.coins(coinLane, 1, Math.max(0, beats * 2 - 4)),
});

// ---------------------------------------------------------------- Residential

export const RESIDENTIAL: Section[] = [
  {
    id: 'out-the-door',
    beats: 16,
    build: (s) => {
      s.coins(0, 0, 12);
      s.ob('boxes', 0, 8);
      s.arcOver(0, 8);
      s.coins(0, 10, 4);
      s.ob('bins', 0, 14);
      s.arcOver(0, 14);
    },
  },
  {
    id: 'hedge-tops',
    title: 'Hedge tops',
    beats: 16,
    build: (s) => {
      // Run along the hedge tops (jump the gaps), or stay on the road.
      s.chain(-1, 2, ['hedgeTop', 4, 'hedgeTop', 4, 'hedgeTop']);
      s.ob('bins', 0, 4);
      s.arcOver(0, 4);
      s.ob('boxes', 1, 8);
      s.coins(1, 1, 5);
      s.ob('note', 0, 11);
      s.ob('note', 1, 11);
    },
  },
  {
    id: 'notes',
    title: '"Sorry we missed you"',
    beats: 16,
    build: (s) => {
      s.ob('note', 0, 4);
      s.ob('note', 1, 4);
      s.coins(-1, 1, 6);
      s.coins(0, 3, 3, { y: -0.3 });
      s.ob('note', -1, 11);
      s.ob('note', 0, 11);
      s.ob('note', 1, 11);
      s.coins(0, 10, 4, { y: -0.35 });
    },
  },
  {
    id: 'two-way',
    title: 'Two-way street',
    beats: 18,
    build: (s) => {
      // Oncoming traffic: read the headlights, step out of the lane (or hop a car's roof).
      s.mover('car', 0, 4, -9);
      s.coins(-1, 2, 5);
      s.mover('van', 1, 8, -8);
      s.mover('car', -1, 11, -10);
      s.coins(0, 9, 5);
      s.mover('car', 0, 14, -9);
      s.mover('car', 1, 14, -9);
      s.coins(-1, 13, 4);
    },
  },
  {
    id: 'runaway',
    title: 'Runaway cart!',
    beats: 16,
    build: (s) => {
      s.mover('cart', 0, 4, -7);
      s.arcOver(0, 4);
      s.mover('rollbin', -1, 7, -6);
      s.mover('rollbin', 1, 7, -6);
      s.coins(0, 6, 3);
      s.mover('cart', 1, 11, -8);
      s.mover('car', -1, 12, -9);
      s.coins(0, 10, 6);
    },
  },
  {
    id: 'salesman',
    title: 'Door-to-door',
    beats: 12,
    build: (s) => {
      s.coins(0, 0, 6);
      s.ob('salesman', 0, 7);
      s.coins(-1, 5, 6);
      s.coins(1, 5, 6);
    },
  },
  {
    id: 'bus-stop',
    title: 'Bus stop',
    beats: 18,
    build: (s) => {
      // Ramp → van roof → jump → the bus's top deck (third height). Down below: zombies and a dog.
      s.chain(0, 2, ['ramp', 'van', 1.5, 'bus']);
      s.ob('ac', 0, 5.6, { y: 2.9 });
      s.special(0, 6.3, 3.5);
      s.ob('zombie', -1, 6, { from: -1 });
      s.ob('dog', 1, 7, { from: 1 });
      s.arcOver(1, 7);
      s.coins(-1, 9, 6);
      s.ob('sprinkler', -1, 13);
      s.ob('sprinkler', 0, 13);
    },
  },
  {
    id: 'traffic-jam',
    title: 'Traffic jam',
    beats: 22,
    build: (s) => {
      // Two lanes of bumper-to-bumper cars crawling your way: jump on and run along the roofs.
      // The third lane has oncoming traffic, so the roofs are the safe road.
      s.convoy(-1, 3, ['car', 0.3, 'car', 0.3, 'van', 0.3, 'car', 0.3, 'car', 0.3, 'van', 0.3, 'car', 0.3, 'car'], 4);
      s.convoy(0, 4, ['car', 0.3, 'car', 0.3, 'car', 2.5, 'van', 0.3, 'car', 0.3, 'car', 0.3, 'car'], 4);
      s.mover('car', 1, 7, -9);
      s.mover('van', 1, 12, -8);
      s.mover('car', 1, 17, -10);
      s.coins(1, 1, 4);
    },
  },
  {
    id: 'convoy',
    title: 'Moving-day convoy',
    beats: 26,
    build: (s) => {
      // Up the loading ramp onto a truck convoy (third height). Jump the gaps, duck the gantry
      // signs, hop the AC units. Fall off and you're back in the traffic.
      s.chain(0, 1, ['rampHi']);
      const after = 1 + 10 / 6;
      s.convoy(0, after, ['truck', 0.3, 'truck', 3.2, 'truck', 0.3, 'truck', 3.4, 'truck', 0.3, 'truck'], 5, [
        { kind: 'ac', at: 9 },
        { kind: 'ac', at: 30 },
      ]);
      s.ob('gantry', 0, after + 6, { y: 2.9 });
      s.ob('gantry', 0, after + 13, { y: 2.9 });
      s.special(0, after + 15.5, 3.6);
      s.mover('car', -1, 6, -10);
      s.mover('bus', 1, 9, -8);
      s.mover('car', -1, 13, -10);
      s.mover('van', 1, 17, -9);
      s.mover('car', -1, 21, -10);
    },
  },
  {
    id: 'backyard-bounce',
    title: 'Backyard bounce',
    beats: 18,
    build: (s) => {
      // A trampoline launches you onto the garage-roof run; switch lanes up there.
      s.ob('trampoline', 1, 3);
      s.chain(1, 4.2, ['carport', 2.5, 'carport', 2.5, 'carport']);
      s.chain(0, 7, ['carport', 3, 'carport']);
      s.special(0, 9.5, 3.5);
      s.mover('cart', -1, 6, -7);
      s.mover('car', 0, 13, -9);
      s.coins(-1, 9, 6);
    },
  },
  rest(8, -1),
  {
    id: 'double-parked',
    title: 'Double-parked',
    beats: 16,
    build: (s) => {
      // Step around it, or jump on the roof and ride it (+250, slow-mo off the end).
      s.ob('van', 0, 4);
      s.coins(0, 4.3, 3, { step: 0.4, y: 1.45 });
      s.coins(-1, 2, 6);
      s.ob('boxes', 1, 4.5);
      s.ob('sprinkler', -1, 10);
      s.ob('sprinkler', 0, 10);
      s.coins(1, 8, 6);
    },
  },
  {
    id: 'carports',
    title: 'Carport roofs',
    beats: 18,
    build: (s) => {
      // Up the porch stairs and along the carport roofs: miss a gap and you just drop to the
      // driveway and run on underneath. The fence on the left is a grind rail.
      s.chain(1, 2, ['stairs', 'carport', 3, 'carport', 3, 'carport']);
      s.special(1, 8.2, 3.5);
      s.chain(-1, 3, ['fence']);
      s.ob('boxes', 0, 6);
      s.arcOver(0, 6);
      s.ob('note', 0, 11);
      s.ob('note', -1, 11);
      s.coins(0, 12, 6);
    },
  },
  {
    id: 'zombies',
    title: 'Phone zombies',
    beats: 16,
    build: (s) => {
      s.ob('zombie', 0, 4, { from: -1 });
      s.coins(1, 1, 6);
      s.ob('zombie', 1, 8, { from: 0 });
      // Only a stomp bounce reaches this one.
      s.special(1, 8.3, 2.6);
      s.ob('zombie', -1, 12, { from: 0 });
      s.coins(0, 10, 6);
    },
  },
  rest(6, 1),
  {
    id: 'cold-brew',
    title: 'The Church of Cold Brew',
    beats: 12,
    build: (s) => {
      s.ob('evangelist', 0, 6);
      s.ob('bins', -1, 6);
      s.coins(0, 1, 8);
      s.coins(1, 4, 5);
    },
  },
  {
    id: 'fence-grind',
    title: 'Fence grind',
    beats: 18,
    build: (s) => {
      s.chain(-1, 1, ['fence']);
      s.chain(1, 6, ['fence', 3, 'fence']);
      s.ob('boxes', 0, 4);
      s.arcOver(0, 4);
      s.ob('note', 0, 9);
      s.ob('bins', 0, 14);
      s.arcOver(0, 14);
    },
  },
  {
    id: 'moving-day',
    title: 'Moving day',
    beats: 20,
    build: (s) => {
      // Loading ramp up to a line of box trucks: jump truck to truck. High risk, high pay.
      s.chain(0, 2, ['rampHi', 'truck', 2.5, 'truck', 2.5, 'truck']);
      s.ob('ac', 0, 5.6, { y: 2.9 });
      s.special(0, 8, 3.6);
      s.ob('zombie', -1, 5, { from: -1 });
      s.ob('sprinkler', 1, 6);
      s.coins(1, 8, 6);
      s.ob('bins', -1, 11);
      s.arcOver(-1, 11);
      s.ob('note', -1, 15);
      s.ob('note', 0, 15);
    },
  },
  {
    id: 'rooftops',
    title: 'Roof run',
    beats: 22,
    build: (s) => {
      // Car → van → van → van on the right; street on the left has its own trouble.
      s.ob('car', 1, 2);
      s.coins(1, 2.2, 2, { y: 1.1, step: 0.35 });
      s.ob('van', 1, 3.6);
      s.coins(1, 3.8, 3, { y: 1.45, step: 0.35 });
      s.ob('van', 1, 5.6);
      s.coins(1, 5.8, 3, { y: 1.45, step: 0.35 });
      s.ob('van', 1, 7.6);
      s.coins(1, 7.8, 2, { y: 1.45, step: 0.35 });
      s.special(1, 8.4, 2.9);
      s.ob('dog', 0, 5, { from: -1 });
      s.arcOver(0, 5);
      s.ob('sprinkler', -1, 9);
      s.ob('sprinkler', 0, 9);
      s.coins(-1, 12, 8);
      s.ob('boxes', 0, 15);
      s.ob('boxes', 1, 15);
      s.arcOver(0, 15);
      s.ob('note', -1, 19);
      s.ob('note', 0, 19);
    },
  },
  rest(6, 0),
  {
    id: 'sidewalk',
    title: 'Sidewalk or street?',
    beats: 24,
    build: (s) => {
      // Sidewalk (left): dogs, the evangelist, the parcel. Street: zombies and vans.
      s.zone(-1, 0, 24, 'sidewalk');
      s.coins(-1, 1, 10);
      s.ob('dog', -1, 7, { from: -1 });
      s.arcOver(-1, 7);
      s.ob('evangelist', -1, 13);
      s.coins(-1, 15, 6);
      s.ob('dog', -1, 19, { from: -1 });
      s.special(-1, 19, 1.7);
      s.ob('zombie', 0, 4, { from: 1 });
      s.ob('van', 1, 6);
      s.coins(1, 6.3, 3, { step: 0.4, y: 1.45 });
      s.ob('zombie', 1, 12, { from: 0 });
      s.ob('van', 0, 16);
      s.coins(0, 16.3, 3, { step: 0.4, y: 1.45 });
      s.ob('bins', 1, 20);
    },
  },
  {
    id: 'rush-hour',
    title: 'Rush hour',
    beats: 16,
    build: (s) => {
      s.ob('note', -1, 2);
      s.ob('note', 0, 2);
      s.ob('note', 1, 2);
      s.ob('zombie', 0, 6, { from: 1 });
      s.ob('van', -1, 8);
      s.ob('boxes', 1, 10);
      s.ob('salesman', 1, 13);
      s.ob('bins', 0, 13);
      s.coins(-1, 9, 6);
      s.arcOver(0, 13);
    },
  },
  rest(8, 0),
];

// ---------------------------------------------------------------- Living Room

export const LIVING: Section[] = [
  {
    id: 'floor-level',
    beats: 14,
    build: (s) => {
      s.coins(0, 0, 10);
      for (const lane of [-1, 0, 1] as Lane[]) s.ob('cable', lane, 8);
      s.arcOver(0, 8);
      s.coins(0, 10, 6);
    },
  },
  {
    id: 'popups',
    title: 'Pop-ups',
    beats: 16,
    build: (s) => {
      s.ob('popup', -1, 4);
      s.ob('popup', 0, 4);
      s.coins(1, 1, 5);
      s.coins(0, 3, 3, { y: -0.35 });
      s.ob('popup', 0, 10);
      s.ob('popup', 1, 10);
      s.coins(-1, 7, 5);
      s.coins(0, 9, 3, { y: -0.35 });
    },
  },
  {
    id: 'pillow-fort',
    title: 'Pillow ramp',
    beats: 14,
    build: (s) => {
      // Up the throw pillow, across the book stack, jump to the footstool (third height).
      s.chain(0, 2, ['pillow', 'bookstack', 2.5, 'footstool']);
      s.special(0, 4.4, 3.5);
      s.ob('popup', -1, 4);
      s.ob('cable', 1, 6);
      s.arcOver(1, 6);
      s.coins(-1, 7, 6);
    },
  },
  {
    id: 'remote',
    title: 'The remote',
    beats: 14,
    build: (s) => {
      s.ob('remote', 1, 3);
      s.coins(1, 3.3, 3, { step: 0.4, y: 0.65 });
      s.special(1, 4.4, 2.3);
      s.ob('mug', -1, 4);
      s.coins(0, 1, 8);
      s.ob('cable', 0, 9);
      s.ob('cable', -1, 9);
      s.arcOver(0, 9);
    },
  },
  {
    id: 'tightrope',
    title: 'Cable tightrope',
    beats: 16,
    build: (s) => {
      // Jump onto the book stack, grind the charger cable to the next stack.
      s.chain(1, 2, ['bookstack', 'tightrope', 'bookstack']);
      s.ob('mug', -1, 3);
      s.ob('popup', 0, 6);
      s.coins(0, 3, 3, { y: -0.35 });
      s.ob('cable', 0, 10);
      s.ob('cable', -1, 10);
      s.arcOver(0, 10);
    },
  },
  {
    id: 'toy-train',
    title: 'The toy train',
    beats: 22,
    build: (s) => {
      // A toy train trundles along the rug: jump aboard and run its length; RC cars come the
      // other way on the open lanes.
      s.convoy(0, 3, ['traincar', 0.4, 'traincar', 0.4, 'traincar', 0.4, 'traincar', 2.6, 'traincar', 0.4, 'traincar', 0.4, 'engine'], 4.5);
      s.mover('rccar', -1, 7, -12);
      s.mover('rccar', 1, 10, -12);
      s.mover('toycar', -1, 14, -9);
      s.mover('rccar', 1, 17, -12);
      s.coins(1, 1, 4);
    },
  },
  rest(6, 0),
  {
    id: 'cookie-wall',
    title: 'Accept all cookies?',
    beats: 12,
    build: (s) => {
      for (const lane of [-1, 0, 1] as Lane[]) s.ob('popup', lane, 6);
      s.coins(0, 2, 4);
      s.coins(0, 5, 3, { y: -0.35 });
      s.coins(1, 8, 5);
    },
  },
  {
    id: 'toy-race',
    title: 'Toy race',
    beats: 16,
    build: (s) => {
      s.mover('toycar', 0, 4, -9);
      s.arcOver(0, 4);
      s.mover('rccar', 1, 7, -12);
      s.mover('toycar', -1, 9, -9);
      s.coins(1, 9, 4);
      s.mover('rccar', 0, 12, -12);
      s.mover('rccar', 1, 12, -12);
      s.coins(-1, 11, 4);
    },
  },
  {
    id: 'armrest',
    title: 'Along the armrest',
    beats: 16,
    build: (s) => {
      s.chain(-1, 2, ['pillow', 1.5, 'armrest']);
      s.special(-1, 4.8, 3.6);
      s.ob('mug', 0, 5);
      s.ob('popup', 1, 8);
      s.coins(1, 4, 4);
      s.ob('cable', 0, 12);
      s.ob('cable', 1, 12);
      s.arcOver(1, 12);
    },
  },
  {
    id: 'mug-alley',
    title: 'Mug alley',
    beats: 16,
    build: (s) => {
      s.ob('mug', -1, 2);
      s.ob('mug', 1, 5);
      s.ob('mug', 0, 9);
      s.ob('book', -1, 9);
      s.coins(0, 1, 6);
      s.coins(-1, 5, 3);
      s.coins(-1, 9.2, 2, { y: 0.7, step: 0.4 });
      s.ob('cable', -1, 13);
      s.ob('cable', 0, 13);
      s.ob('cable', 1, 13);
      s.arcOver(-1, 13);
    },
  },
  {
    id: 'shelf-run',
    title: 'Shelf run',
    beats: 16,
    build: (s) => {
      // Book stairs (jump, jump, jump) to the shelves; or run under them on the rug.
      s.chain(0, 2, ['book', 'bookstack', 2, 'shelf', 2.5, 'shelf']);
      s.chain(1, 3, ['shelf', 2, 'shelf'], { coins: false });
      s.coins(1, 3, 6);
      s.ob('popup', -1, 6);
      s.ob('cable', -1, 10);
      s.arcOver(-1, 10);
    },
  },
  rest(6, -1),
  {
    id: 'book-stairs',
    title: 'Book stairs',
    beats: 20,
    build: (s) => {
      // Paperback → remote → book stack: a little rooftop run across the rug.
      s.ob('book', 0, 2);
      s.coins(0, 2.1, 2, { y: 0.7, step: 0.3 });
      s.ob('remote', 0, 3);
      s.coins(0, 3.3, 3, { y: 0.65, step: 0.4 });
      s.ob('bookstack', 0, 5);
      s.coins(0, 5.1, 2, { y: 1.45, step: 0.3 });
      s.special(0, 6, 3.0);
      s.ob('popup', -1, 4);
      s.ob('popup', 1, 4);
      s.ob('cable', -1, 10);
      s.ob('cable', 0, 10);
      s.ob('cable', 1, 10);
      s.arcOver(0, 10);
      s.ob('mug', 0, 14);
      s.ob('popup', -1, 16);
      s.ob('popup', 1, 16);
      s.coins(1, 12, 6);
    },
  },
  {
    id: 'ad-storm',
    title: 'Ad storm',
    beats: 16,
    build: (s) => {
      s.ob('popup', 0, 2);
      s.ob('popup', 1, 2);
      s.ob('cable', -1, 4);
      s.ob('cable', 0, 4);
      s.ob('cable', 1, 4);
      s.ob('popup', -1, 7);
      s.ob('popup', 0, 7);
      s.ob('mug', 1, 9);
      s.ob('bookstack', -1, 11);
      s.coins(-1, 11.1, 2, { y: 1.45, step: 0.3 });
      s.special(-1, 12, 3.0);
      s.ob('cable', 0, 13);
      s.ob('cable', 1, 13);
      s.coins(0, 0, 4);
      s.arcOver(0, 13);
    },
  },
  rest(8, 0),
];

export const STAGES: StageDef[] = [
  {
    id: 'residential',
    name: 'Residential Street',
    setting: 'outdoor',
    sizeLabel: 'FULL SIZE',
    baseSpeed: 12,
    bpm: 120,
    runway: 36,
    sections: RESIDENTIAL,
    boss: 'salesman',
    bossBeats: 110,
    specialName: 'Lost parcel',
    specialKind: 'parcel',
  },
  {
    id: 'living',
    name: 'Living Room',
    setting: 'indoor',
    sizeLabel: 'TINY · 1/30 SCALE',
    baseSpeed: 12.5,
    bpm: 120,
    runway: 32,
    sections: LIVING,
    boss: 'tv',
    bossBeats: 110,
    specialName: 'Lost sock',
    specialKind: 'sock',
  },
];

// ---------------------------------------------------------------- placement

export interface PlacedObstacle {
  id: number;
  kind: KindId;
  lane: Lane;
  /** Lane it drifts in from. */
  from: Lane;
  /** Near edge along the track, m (moves for boss projectiles). */
  z: number;
  len: number;
  /** Current lateral position, m (moves for entrances / the cart). */
  x: number;
  /** Height of whatever it stands on (0 = floor), m. */
  base: number;
  /** For movers: where (track z) it meets the runner. */
  meet?: number;
  /** Movers in one group (a convoy) join the road together. */
  group?: number;
  /** A warning was given for it. */
  warned?: boolean;
  /** World speed along the track, m/s (boss projectiles come at you: < 0). */
  vz: number;
  def: ObstacleKind;
  /** Runtime flags. */
  hit: boolean;
  cleared: boolean;
  /** Knocked over by a stomp or boost smash. */
  smashed: boolean;
  /** Cleared by arms up. */
  posed: boolean;
  ridden: boolean;
  /** Player was in its lane while it was in reach. */
  near: boolean;
}

export interface PlacedCoin {
  id: number;
  lane: Lane;
  z: number;
  y: number;
  taken: boolean;
  /** Coins riding on a convoy. */
  vz?: number;
  meet?: number;
  group?: number;
}

export interface PlacedSpecial extends PlacedCoin {
  kind: SpecialKind;
}

export interface Zone {
  lane: Lane;
  from: number;
  to: number;
  kind: 'sidewalk';
}

export interface SectionMark {
  id: string;
  title?: string;
  z: number;
  pace: number;
  breather?: boolean;
}

export interface Track {
  stage: StageDef;
  beatLen: number;
  obstacles: PlacedObstacle[];
  /** Movers not yet on the road, sorted by meeting point. */
  movers: PlacedObstacle[];
  /** Coins riding on convoys, not yet on the road. */
  moverCoins: PlacedCoin[];
  coins: PlacedCoin[];
  specials: PlacedSpecial[];
  powers: PlacedPower[];
  zones: Zone[];
  sections: SectionMark[];
  moments: PlacedMoment[];
  /** Where the boss arena starts and ends, m. */
  bossStart: number;
  bossEnd: number;
  /** Stage end, m. */
  length: number;
}

let nextId = 1;

export function placeObstacle(kind: KindId, lane: Lane, z: number, opts: { from?: Lane; len?: number; vz?: number; y?: number } = {}): PlacedObstacle {
  const def: ObstacleKind = KINDS[kind];
  return {
    id: nextId++,
    kind,
    lane,
    from: opts.from ?? lane,
    z,
    len: opts.len ?? def.len,
    x: lane * LANE_W,
    base: opts.y ?? 0,
    vz: opts.vz ?? 0,
    def,
    hit: false,
    cleared: false,
    smashed: false,
    posed: false,
    ridden: false,
    near: false,
  };
}

/** Lane width, m. Same at both sizes. */
export const LANE_W = 2.1;

/** Lays the sections end to end on the beat grid, then the boss arena. */
/**
 * The floor is lava: a safe lane per step, always a different one from the last, mostly
 * a single step over (sometimes all the way across). Seeded, so a track is the same each time.
 */
export function lavaLanes(n: number, seed: number): Lane[] {
  let r = (seed * 2654435761) >>> 0;
  const rnd = () => ((r = (r * 1103515245 + 12345) >>> 0) / 4294967296);
  const out: Lane[] = [];
  let prev: Lane = 0;
  for (let i = 0; i < n; i++) {
    const next: Lane = i === 0 ? (rnd() < 0.5 ? -1 : 1) : prev === 0 ? (rnd() < 0.5 ? -1 : 1) : rnd() < 0.72 ? 0 : (-prev as Lane);
    out.push(next);
    prev = next;
  }
  return out;
}

export function buildTrack(stage: StageDef): Track {
  const bl = beatLen(stage);
  const obstacles: PlacedObstacle[] = [];
  const movers: PlacedObstacle[] = [];
  const moverCoins: PlacedCoin[] = [];
  const coins: PlacedCoin[] = [];
  const specials: PlacedSpecial[] = [];
  const powers: PlacedPower[] = [];
  const zones: Zone[] = [];
  const sections: SectionMark[] = [];
  const moments: PlacedMoment[] = [];
  let base = stage.runway;
  let bossStart = 0;
  let bossEnd = 0;
  const all = [...stage.sections, null, ...(stage.after ?? [])];
  for (const sec of all) {
    if (!sec) {
      // The boss arena: clear track sized for the fight.
      bossStart = base;
      base += stage.boss ? stage.bossBeats * bl : 0;
      bossEnd = base;
      continue;
    }
    const at = (beat: number) => base + beat * bl;
    sections.push({ id: sec.id, title: sec.title, z: base, pace: sec.pace ?? 1, breather: sec.breather });
    sec.build({
      ob: (kind, lane, beat, opts) => obstacles.push(placeObstacle(kind, lane, at(beat), opts)),
      mover: (kind, lane, beat, vz) => {
        const o = placeObstacle(kind, lane, at(beat), { vz });
        o.meet = at(beat);
        movers.push(o);
      },
      convoy: (lane, beat, items, vz, attach = []) => {
        const group = nextId++;
        const z0 = at(beat);
        let off = 0;
        for (const it of items) {
          if (typeof it === 'number') {
            off += it;
            continue;
          }
          const k: ObstacleKind = KINDS[it];
          const o = placeObstacle(it, lane, z0 + off, { vz });
          o.meet = z0 + off;
          o.group = group;
          movers.push(o);
          if (k.ride) for (let c = 0.8; c < k.len - 0.4; c += 2.2) moverCoins.push({ id: nextId++, lane, z: z0 + off + c, y: k.top ?? 0, taken: false, vz, meet: z0 + off + c, group });
          // Things on the roof at that height.
          for (const a of attach) {
            if (a.at >= off && a.at < off + k.len) {
              const x = placeObstacle(a.kind, lane, z0 + a.at, { vz, y: k.top ?? 0 });
              x.meet = z0 + a.at;
              x.group = group;
              movers.push(x);
            }
          }
          off += k.len;
        }
      },
      chain: (lane, beat, items, opts = {}) => {
        let z = at(beat);
        for (const it of items) {
          if (typeof it === 'number') {
            z += it;
            continue;
          }
          const k: ObstacleKind = KINDS[it];
          obstacles.push(placeObstacle(it, lane, z, { y: opts.y }));
          if (opts.coins !== false && (k.ride || k.ramp)) {
            for (let c = 0.8; c < k.len - 0.4; c += 2.2) {
              const y = (opts.y ?? 0) + (k.ramp ? (k.top ?? 0) * (c / k.len) : k.top ?? 0);
              coins.push({ id: nextId++, lane, z: z + c, y, taken: false });
            }
          }
          z += k.len;
        }
        return (z - base) / bl;
      },
      coins: (lane, beat, count, opts = {}) => {
        const step = opts.step ?? 0.5;
        for (let i = 0; i < count; i++) {
          const f = count > 1 ? i / (count - 1) : 0.5;
          coins.push({ id: nextId++, lane, z: at(beat + i * step), y: (opts.y ?? 0) + (opts.arc ?? 0) * Math.sin(Math.PI * f), taken: false });
        }
      },
      arcOver: (lane, beat, y = 0) => {
        for (let i = 0; i < 5; i++) {
          const f = i / 4;
          coins.push({ id: nextId++, lane, z: at(beat - 0.55 + i * 0.3), y: y + 1.5 * Math.sin(Math.PI * f), taken: false });
        }
      },
      special: (lane, beat, y = 0.4) => specials.push({ id: nextId++, lane, z: at(beat), y, taken: false, kind: stage.specialKind }),
      power: (lane, beat, kind, y = 0.5) => powers.push({ id: nextId++, lane, z: at(beat), y, taken: false, kind }),
      zone: (lane, fromBeat, toBeat, kind) => zones.push({ lane, from: at(fromBeat), to: at(toBeat), kind }),
      moment: (beat, m) => {
        const len = m.kind === 'dance' ? (m.steps ?? '').length + 1 : m.kind === 'pursuit' || m.kind === 'lava' ? m.amount ?? 16 : 0;
        const pm: PlacedMoment = { ...m, z: at(beat), end: at(beat + len) };
        if (m.kind === 'lava') pm.lanes = lavaLanes(Math.ceil(len / (m.rate ?? 2)), Math.round(pm.z));
        moments.push(pm);
      },
    });
    base += sec.beats * bl;
  }
  const length = base + 20;
  obstacles.sort((a, b) => a.z - b.z);
  movers.sort((a, b) => a.meet! - b.meet!);
  moverCoins.sort((a, b) => a.meet! - b.meet!);
  coins.sort((a, b) => a.z - b.z);
  specials.sort((a, b) => a.z - b.z);
  powers.sort((a, b) => a.z - b.z);
  moments.sort((a, b) => a.z - b.z);
  return { stage, beatLen: bl, obstacles, movers, moverCoins, coins, specials, powers, zones, sections, moments, bossStart, bossEnd, length };
}
