import type { ActionFrame, ArmPose, GameActionEvent } from '../input/actions';
import { makeBoss, type Boss } from './boss';
import { LANE_W, MIMIC, STAGES, buildTrack, type Lane, type MomentWho, type PlacedMoment, type PlacedObstacle, type Pose, type PowerKind, type StageDef, type Track } from './content';
import { transitionBetween, type Transition } from './session';

/** Tuning. Same at both sizes: only the art scales. */
export const TUNE = {
  laneW: LANE_W,
  gravity: 32,
  jumpV: 11, // peak ≈ 1.9 m, ≈ 0.69 s in the air
  stompV: 10,
  fastFallV: -15,
  standH: 1.8,
  crouchH: 0.85,
  duckMin: 0.65,
  /** Grace for jump pressed just before landing / just after leaving a ledge. */
  jumpBuffer: 0.15,
  coyote: 0.1,
  halfDepth: 0.3,
  hitHalfWidth: 0.8,
  coinHalfWidth: 0.95,
  magnetHalfWidth: 3.4,
  /** A second stumble within this many seconds of the first = caught. */
  catchWindow: 5,
  /** Seconds after a boss falls for its mask to come off, before the stage moves on. */
  revealTime: 3.6,
  /** Movers appear this many seconds before they meet you; they're announced at warnTime. */
  moverLead: 3.6,
  warnTime: 1.7,
  pacePerMin: 0.02,
  paceCap: 0.2,
  /** Seconds of clean running for the chaser to fall all the way back. */
  chaseFall: 6,
  caughtTime: 1.6,
  stumblePenalty: 25,
  hitPenalty: 50,
  invuln: 1.4,
  stumble: 0.7,
  boostTime: 4,
  boostSpeed: 1.45,
  effortSpeed: 0.25,
  beamTime: 4.2,
  countdown: 3,
  coinBoost: 0.02,
  clearBoost: 0.05,
  closeCall: 50,
  poseRange: 18,
  specialPoints: 500,
  // Moves and moments (never slower than your cruise speed).
  poseWindow: 0.3, // a pose counts if you held it within this many seconds of the gate
  pursuitGap: 18, // m: where a pursuer starts behind you
  pursuitSpeed: 1.12, // x your cruise speed
  sprintGain: 0.4, // running in place flat out: up to +40 % speed while chased
  catchGap: 1.2,
  lavaGrace: 0.5, // beats onto a lava tile before it burns
  danceWindow: 0.3, // beats either side of a floor move
  glideGravity: 0.12,
  glideFall: 1.4, // m/s: slowest you sink with arms out
  hardLanding: -18.5, // m/s: coming down faster than this (a roof without gliding) is a stumble
  punchReach: 3.4,
  mimicTime: 4, // seconds to copy a power-up's move
  doorDist: 26, // shrink: run this far past the stage end, through your own pet door
} as const;

export type Phase = 'countdown' | 'running' | 'beam' | 'over' | 'finished';

export type WordTone = 'good' | 'great' | 'bad' | 'boss';

export type GameEvent =
  | { type: 'coin'; points: number; lane: Lane; z: number; y: number }
  | { type: 'clear'; points: number }
  | { type: 'bonus'; points: number; label: string }
  | { type: 'smash'; points: number; label: string }
  | { type: 'stomp'; points: number; label: string; kind?: string; quip?: string; lane?: Lane; z?: number; y?: number }
  | { type: 'rescue'; points: number; count: number; lane: Lane; z: number }
  | { type: 'abducted'; lane: Lane; z: number }
  | { type: 'bonk'; hits: number }
  | { type: 'goal'; label: string; points: number }
  | { type: 'sectionStart'; id: string }
  | { type: 'reflect'; points: number; lane: Lane; z: number }
  | { type: 'pose'; points: number; label: string; id: number }
  | { type: 'close'; points: number; label: string }
  | { type: 'special'; points: number; name: string; count: number; total: number; lane: Lane; z: number; y: number }
  | { type: 'word'; text: string; tone: WordTone }
  | { type: 'slowmo'; seconds: number; scale: number }
  | { type: 'hit'; label: string; chaser: string }
  | { type: 'caught'; penalty: number; chaser: string }
  | { type: 'released' }
  | { type: 'runOver'; score: number }
  | { type: 'grindStart' }
  | { type: 'power'; kind: PowerKind; seconds: number }
  | { type: 'powerEnd'; kind: PowerKind }
  | { type: 'incoming'; lane: Lane; kind: string; id: number }
  | { type: 'chaserGone' }
  | { type: 'jump' }
  | { type: 'land'; vy: number }
  | { type: 'boostReady' }
  | { type: 'boostStart' }
  | { type: 'boostEnd' }
  | { type: 'section'; title: string }
  | { type: 'bossStart'; name: string }
  | { type: 'bossHit'; hp: number }
  | { type: 'bossEnd'; won: boolean }
  | { type: 'beam'; transition: Transition }
  | { type: 'stage'; index: number; stage: StageDef }
  | { type: 'finish'; score: number }
  | { type: 'choice'; id: string; pick: Lane; label: string }
  | { type: 'gate'; ok: boolean; pose: Pose; who: MomentWho; label: string; id: number }
  | { type: 'pursuit'; step: 'start' | 'close' | 'caught' | 'escaped'; who: MomentWho }
  | { type: 'lava'; step: 'start' | 'switch' | 'burn' | 'end' }
  | { type: 'beatStep'; ok: boolean; streak: number; move: string; points: number }
  | { type: 'danceEnd'; hits: number; total: number }
  | { type: 'blocked'; points: number; lane: Lane; z: number; y: number }
  | { type: 'punch'; hit: boolean; lane: Lane; z: number }
  | { type: 'glide'; on: boolean }
  | { type: 'mimic'; step: 'ask' | 'done' | 'missed'; kind: PowerKind; need: Pose | 'punch' };

/** A pose gate: a wall across the road you go through by striking its pose (track moments and the TV's). */
export interface Gate {
  id: number;
  z: number;
  pose: Pose;
  who: MomentWho;
  label: string;
  done: boolean;
  ok: boolean;
}

/** Something chasing you (the mower, the cat): how far behind it is. */
export interface Pursuit {
  m: PlacedMoment;
  gap: number;
  close: boolean;
  caught: number;
}

let gateId = 1;

export interface SimOptions {
  stages?: StageDef[];
  startStage?: number;
  /** Deals the n-th place on demand, forever (endless and story). */
  director?: (n: number) => StageDef;
  /** Getting caught never ends the run (story, challenge). */
  forgiving?: boolean;
}

type Obs = PlacedObstacle & { contactT?: number; close?: boolean };

const smooth = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};

export class RunnerSim {
  readonly stages: StageDef[];
  stageIndex = 0;
  track!: Track;
  /** Obstacles that move along the track (traffic, convoys, boss projectiles); not sorted. */
  dyn: Obs[] = [];
  /** Coins riding on convoys. */
  dynCoins: import('./content').PlacedCoin[] = [];
  boss: Boss | null = null;
  phase: Phase = 'countdown';
  phaseTime = 0;
  /** How the current stage change happens (while phase is 'beam'). */
  transition: Transition = 'shrink';

  /** Distance along the stage, m. */
  d = 0;
  speed = 0;
  lane: Lane = 0;
  x = 0;
  y = 0;
  vy = 0;
  grounded = true;
  groundH = 0;
  duckT = 0;
  airT = 0;
  jumpBufferT = 0;

  /** Running speed without boost or stumbles, m/s: only goes up. */
  cruise = 0;
  /** Metres run this session, all stages. */
  distance = 0;
  /** Seconds spent running this session (across stages): the pace builds with it. */
  runTime = 0;
  /** Sideways speed, m/s (for leaning and camera roll). */
  lateralV = 0;

  /** Pace multiplier: +2 % per minute of running, capped at +20 % (minute 10). */
  get paceMult(): number {
    const min = this.runTime / 60;
    const base = Math.min(TUNE.paceCap, min * TUNE.pacePerMin);
    // Unlimited runs keep climbing after minute 10 (+1.5 %/min, to +40 % in all).
    return 1 + (this.unlimited ? Math.min(0.4, base + Math.max(0, min - 10) * 0.015) : base);
  }

  /** The active power-up and its seconds left. */
  power: PowerKind | null = null;
  powerT = 0;
  powerMax = 0;
  /** Aliens popped (stomped, bonked, toppled, bounced) and neighbours rescued, this run. */
  popped = 0;
  rescued = 0;
  private poppedAtStage = 0;
  private rescuedAtStage = 0;
  private goalMet = false;
  /** Chapters whose goal was met (story mode). */
  goalsMet = 0;

  /** Story: progress toward the current chapter's goal. */
  get goal(): { have: number; target: number; label: string; met: boolean } | null {
    const g = this.stage.chapter?.goal;
    if (!g) return null;
    const have = g.kind === 'pop' ? this.popped - this.poppedAtStage : this.rescued - this.rescuedAtStage;
    return { have: Math.min(have, g.target), target: g.target, label: g.label, met: have >= g.target };
  }
  /** A lane iced by the Fridge: a lane change from it slides you two lanes. */
  icedLane: Lane | null = null;
  /** How close the chaser is: 0 = gone, 1 = right behind you. */
  chase = 0;
  /** Seconds left of being caught (held, not running). */
  caughtT = 0;
  timesCaught = 0;
  stumbles = 0;
  private lastStumbleT = -99;
  score = 0;
  stageStartScore = 0;
  combo = 0;
  bestCombo = 0;
  coins = 0;
  specials = 0;
  specialsTotal = 0;
  boost = 0;
  boostT = 0;
  invulnT = 0;
  stumbleT = 0;
  effort = 0;
  time = 0;
  closeCalls = 0;
  bossesBeaten = 0;
  lastJumpT = -9;
  private lastDuckT = -9;
  private leftLane: Lane | null = null;
  private leftAt = -9;
  private sectionIdx = 0;
  private momentIdx = 0;
  /** Pose gates ahead (and behind, resolved). */
  gates: Gate[] = [];
  /** The chase you're in, if any. */
  pursuit: Pursuit | null = null;
  /** The floor-is-lava stretch you're in: its moment and the step you're on. */
  lava: { m: PlacedMoment; step: number; burned: boolean } | null = null;
  /** The floor moves you're on: which step is next, and the streak. */
  dance: { m: PlacedMoment; idx: number; streak: number; hits: number } | null = null;
  /** A power-up waiting for you to copy its move. */
  mimic: { kind: PowerKind; need: Pose | 'punch'; t: number; got: number } | null = null;
  /** Gliding with arms out. */
  gliding = false;
  /** The arm pose this frame. */
  arms: ArmPose | null = null;
  /** When each pose was last held (sim time). */
  private poseSeen: Record<Pose, number> = { up: -9, out: -9, shield: -9, crouch: -9 };
  lastPunchT = -9;
  /** Story choices made this run, by id: the lane you were in (-1 left, 0 neither, 1 right). */
  choices: Record<string, Lane> = {};
  private lastAbsLane: Lane | null = null;
  private events: GameEvent[] = [];
  /** Recent actions for the dev overlay. */
  readonly actionLog: GameActionEvent[] = [];

  readonly director?: (n: number) => StageDef;
  readonly forgiving: boolean;

  /** Endless: getting caught ends the run (you may keep going, for a price). */
  get endless(): boolean {
    return !!this.director && !this.forgiving;
  }

  /** The run goes on forever (endless or story). */
  get unlimited(): boolean {
    return !!this.director;
  }

  constructor(opts: SimOptions = {}) {
    this.director = opts.director;
    this.forgiving = !!opts.forgiving;
    this.stages = opts.director ? [] : opts.stages ?? STAGES;
    this.loadStage(opts.startStage ?? 0);
    this.phase = 'countdown';
  }

  get stage(): StageDef {
    return this.stages[this.stageIndex];
  }

  get crouching(): boolean {
    return this.duckT > 0;
  }

  get boosting(): boolean {
    return this.boostT > 0;
  }

  get comboMult(): number {
    return Math.min(5, 1 + Math.floor(this.combo / 10));
  }

  /** Everything that multiplies points right now. */
  get mult(): number {
    return this.comboMult * (this.boosting ? 2 : 1) * (this.power === 'suit' ? 2 : 1) * (1 + 0.5 * this.effort);
  }

  /** Stage progress 0..1. */
  get progress(): number {
    return Math.min(1, this.d / this.track.length);
  }

  /** Music position in beats from the end of the runway. */
  get beat(): number {
    return (this.d - this.stage.runway) / this.track.beatLen;
  }

  get inBoss(): boolean {
    return this.d >= this.track.bossStart && this.d < this.track.bossEnd;
  }

  drainEvents(): GameEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  emit(e: GameEvent) {
    this.events.push(e);
  }

  word(text: string, tone: WordTone = 'good') {
    this.emit({ type: 'word', text, tone });
  }

  /** Add points with the multiplier; returns what was added. */
  award(base: number): number {
    const p = Math.round(base * this.mult);
    this.score += p;
    return p;
  }

  private loadStage(i: number) {
    // Endless: deal places as needed, always one ahead (the scenery wants to know what's next).
    if (this.director) while (this.stages.length <= i + 1) this.stages.push(this.director(this.stages.length));
    this.stageIndex = i;
    this.track = buildTrack(this.stages[i]);
    this.dyn = [];
    this.dynCoins = [];
    this.boss = null;
    this.d = 0;
    this.lane = 0;
    this.x = 0;
    this.y = 0;
    this.vy = 0;
    this.grounded = true;
    this.groundH = 0;
    this.duckT = 0;
    this.chase = 0;
    this.caughtT = 0;
    this.icedLane = null;
    this.power = null;
    this.powerT = 0;
    this.invulnT = 0;
    this.stumbleT = 0;
    this.sectionIdx = 0;
    this.momentIdx = 0;
    this.pursuit = null;
    this.lava = null;
    this.dance = null;
    this.mimic = null;
    this.gliding = false;
    this.gates = this.track.moments
      .filter((m) => m.kind === 'pose')
      .map((m) => ({ id: gateId++, z: m.z, pose: m.pose ?? 'up', who: m.who ?? 'hedge', label: m.label ?? 'PERFECT FIT', done: false, ok: false }));
    this.specialsTotal = this.track.specials.length;
    this.specials = 0;
    this.stageStartScore = this.score;
    this.poppedAtStage = this.popped;
    this.rescuedAtStage = this.rescued;
    this.goalMet = false;
    this.phaseTime = 0;
    this.emit({ type: 'stage', index: i, stage: this.stages[i] });
  }

  /** Retry the current stage from its start (after a fail). */
  retryStage() {
    this.score = this.stageStartScore;
    this.combo = 0;
    this.boost = 0;
    this.boostT = 0;
    this.loadStage(this.stageIndex);
    this.phase = 'countdown';
  }

  step(dt: number, frame: ActionFrame) {
    dt = Math.min(dt, 1 / 20);
    this.time += dt;
    this.phaseTime += dt;
    for (const e of frame.events) {
      this.actionLog.push(e);
      if (this.actionLog.length > 12) this.actionLog.shift();
    }
    this.effort += (frame.effort - this.effort) * Math.min(1, dt * 3);

    switch (this.phase) {
      case 'countdown':
        // Lanes work during the countdown so the player can line up.
        for (const e of frame.events) this.applyLane(e.action);
        this.applyAbsLane(frame.lane);
        this.moveSideways(dt);
        if (this.phaseTime >= TUNE.countdown) this.setPhase('running');
        return;
      case 'beam': {
        // Every transition keeps you running: shrink runs you through your front door's pet
        // door (the Agency shrink ray takes you down on the way), grow out of one, walk round a corner.
        if (this.transition === 'shrink') {
          this.lane = 0;
          this.speed = Math.max(this.speed, this.stage.baseSpeed * 0.9);
        }
        this.moveSideways(dt);
        this.d += this.speed * dt;
        if (this.transitionProgress >= 1) {
          this.loadStage(this.stageIndex + 1);
          this.y = 0;
          this.grounded = true;
          this.speed = this.stage.baseSpeed * this.paceMult;
          this.setPhase('running');
        }
        return;
      }
      case 'finished':
      case 'over':
        this.speed *= Math.pow(0.05, dt);
        return;
      case 'running':
        this.run(dt, frame);
    }
  }

  private setPhase(p: Phase) {
    this.phase = p;
    this.phaseTime = 0;
  }

  private applyLane(a: string) {
    const before = this.lane;
    // On ice you slide: two lanes if there's room.
    const n = this.icedLane !== null && this.lane === this.icedLane && this.grounded ? 2 : 1;
    if (a === 'laneLeft') this.lane = Math.max(-1, this.lane - n) as Lane;
    else if (a === 'laneRight') this.lane = Math.min(1, this.lane + n) as Lane;
    if (this.lane !== before) {
      this.leftLane = before;
      this.leftAt = this.time;
    }
  }

  private applyAbsLane(lane: Lane | null) {
    if (lane !== null && lane !== this.lastAbsLane && lane !== this.lane) {
      this.leftLane = this.lane;
      this.leftAt = this.time;
      this.lane = lane;
    }
    this.lastAbsLane = lane;
  }

  private moveSideways(dt: number) {
    const tx = this.lane * TUNE.laneW;
    const before = this.x;
    this.x += (tx - this.x) * Math.min(1, dt * 17);
    this.lateralV = dt > 0 ? (this.x - before) / dt : 0;
  }

  private tryJump(): boolean {
    if (this.grounded || this.airT < TUNE.coyote) {
      this.vy = TUNE.jumpV;
      this.grounded = false;
      this.airT = TUNE.coyote;
      this.duckT = 0;
      this.jumpBufferT = 0;
      this.lastJumpT = this.time;
      this.emit({ type: 'jump' });
      return true;
    }
    return false;
  }

  /** Bounce off something you landed on (stomps). */
  bounce() {
    this.vy = TUNE.stompV;
    this.grounded = false;
    this.airT = TUNE.coyote;
  }

  /** Arms up: the boss, then a pose set piece ahead, then the boost meter. */
  private onBoostAction() {
    if (this.boss?.onBoost(this)) return;
    let best: Obs | null = null;
    for (const o of this.track.obstacles) {
      if (o.z > this.d + TUNE.poseRange) break;
      if (!o.def.pose || o.posed || o.hit || o.smashed || o.z + o.len < this.d) continue;
      if (!best) best = o;
    }
    if (best) {
      for (const o of this.track.obstacles) if (o.def.pose && Math.abs(o.z - best.z) < 2) o.posed = true;
      const pose = best.def.pose!;
      const points = this.award(pose.points);
      this.combo++;
      this.emit({ type: 'pose', points, label: pose.label, id: best.id });
      this.word(pose.label, 'great');
      return;
    }
    if (this.power === 'umbrella') {
      const beam = [...this.dyn, ...this.track.obstacles.filter((o) => o.z < this.d + 14)].find(
        (o) => o.def.reflect && !o.smashed && !o.hit && Math.abs(o.x - this.x) < 1.2 && o.z + o.len > this.d - 0.5 && o.z < this.d + 12,
      );
      if (beam) {
        beam.smashed = true;
        this.popped++;
        this.bumpCombo();
        const points = this.award(300);
        this.emit({ type: 'reflect', points, lane: beam.lane, z: beam.z });
        this.word('BOUNCED IT BACK!', 'great');
        return;
      }
    }
    if (this.power === 'mallet') {
      // Bonk everything in your lane within reach.
      let hits = 0;
      for (const o of [...this.dyn, ...this.track.obstacles.filter((x) => x.z < this.d + 6)]) {
        if (o.smashed || o.hit || o.def.ride || o.def.ramp || o.def.roof || o.def.rescue || o.def.vehicle) continue;
        if (Math.abs(o.x - this.x) > 1.2 || o.z + o.len < this.d - 0.5 || o.z > this.d + 5) continue;
        if (o.base > this.y + 1.8 || o.base + (o.def.top ?? 2) < this.y - 0.5) continue;
        o.smashed = true;
        hits++;
        if (o.def.alien) this.popped++;
        this.bumpCombo();
        const points = this.award(o.def.alien ? 200 : 60);
        this.emit({ type: 'stomp', points, label: o.def.alien ? 'BONK!' : 'WHACK', kind: o.kind, quip: o.def.quips?.[(o.id * 7) % o.def.quips.length], lane: o.lane, z: o.z, y: o.base + 1 });
      }
      this.emit({ type: 'bonk', hits });
      return;
    }
    if (this.boost >= 1 && !this.boosting) {
      this.boostT = TUNE.boostTime;
      this.emit({ type: 'boostStart' });
      this.word('BOOST!', 'great');
    }
  }

  private run(dt: number, frame: ActionFrame) {
    if (this.caughtT > 0) {
      // Held by the chaser: no running, no input, then off you go with a head start.
      this.caughtT -= dt;
      this.speed *= Math.pow(0.02, dt);
      this.d += this.speed * dt;
      if (this.caughtT <= 0) {
        this.caughtT = 0;
        if (this.endless) {
          this.setPhase('over');
          this.emit({ type: 'runOver', score: Math.round(this.score) });
          return;
        }
        this.chase = 0;
        this.invulnT = 2;
        this.emit({ type: 'released' });
      }
      return;
    }
    // Clean running lets the chaser fall back.
    if (this.chase > 0 && this.stumbleT <= 0) {
      this.chase = Math.max(0, this.chase - dt / TUNE.chaseFall);
      if (this.chase === 0) this.emit({ type: 'chaserGone' });
    }
    // Arms: what you're holding now, and when you last held each pose.
    this.arms = frame.arms ?? null;
    if (this.arms) this.poseSeen[this.arms] = this.time;
    for (const e of frame.events) {
      switch (e.action) {
        case 'laneLeft':
        case 'laneRight':
          this.applyLane(e.action);
          break;
        case 'jump':
          if (!this.tryJump()) this.jumpBufferT = TUNE.jumpBuffer;
          break;
        case 'crouch':
          if (this.duckT <= 0) this.lastDuckT = this.time;
          this.duckT = TUNE.duckMin;
          if (!this.grounded) this.vy = Math.min(this.vy, TUNE.fastFallV);
          break;
        case 'boost':
          // A tap of arms-up counts as the pose for a moment.
          this.poseSeen.up = this.time;
          this.onBoostAction();
          break;
        case 'punch':
          this.onPunch();
          break;
      }
    }
    if (this.crouching) this.poseSeen.crouch = this.time;
    this.applyAbsLane(frame.lane);

    // Section banners.
    const secs = this.track.sections;
    while (this.sectionIdx < secs.length && this.d >= secs[this.sectionIdx].z) {
      const t = secs[this.sectionIdx].title;
      if (t) this.emit({ type: 'section', title: t });
      this.emit({ type: 'sectionStart', id: secs[this.sectionIdx].id });
      this.sectionIdx++;
    }
    const ms = this.track.moments;
    while (this.momentIdx < ms.length && this.d >= ms[this.momentIdx].z) {
      const m = ms[this.momentIdx++];
      // Only the one you just reached (not any skipped past in one jump).
      if (this.d - m.z < 8 || (m.end > m.z && this.d < m.end)) this.startMoment(m);
    }
    if (!this.boss && this.stage.boss && this.inBoss) {
      this.boss = makeBoss(this.stage.boss, this);
      this.emit({ type: 'bossStart', name: this.boss.name });
    }

    // Speed.
    const s = this.stage;
    this.runTime += dt;
    const sec = this.track.sections[Math.max(0, this.sectionIdx - 1)];
    const sectionPace = this.inBoss ? 1 : sec?.pace ?? 1;
    // Cruise speed only ever builds (pace over the session, the warm-up easing in, running
    // hard in place). It never drops back, so there are no unnatural slow spots.
    const cap = s.baseSpeed * this.paceMult * (1 + TUNE.effortSpeed);
    this.cruise = Math.min(cap, Math.max(this.cruise, s.baseSpeed * this.paceMult * sectionPace * (1 + TUNE.effortSpeed * this.effort)));
    let target = this.cruise;
    // Chased: sprinting (running in place hard) is real extra speed.
    if (this.pursuit) target *= 1 + TUNE.sprintGain * this.effort;
    if (this.boosting) target *= TUNE.boostSpeed;
    if (this.power === 'cart') target *= 1.25;
    if (this.stumbleT > 0) target *= 0.55;
    // Speed up briskly; settle back from a boost gently.
    this.speed += (target - this.speed) * Math.min(1, dt * (target > this.speed ? 4 : 1.2));
    const prevD = this.d;
    this.d += this.speed * dt;
    this.distance += this.speed * dt;
    this.score += this.speed * dt * 0.5 * (1 + this.effort);

    this.moveSideways(dt);
    this.moveObstacles(dt);
    this.updateMoves(dt, prevD, frame);
    this.boss?.update(this, dt);
    if (this.boss?.done && this.inBoss) {
      this.bossOverT += dt;
      // Give the reveal ~3.5 s (a loss just a moment), then close the arena: no empty running.
      if (this.bossOverT > (this.boss.won ? TUNE.revealTime : 1.2)) this.closeArena();
    } else this.bossOverT = 0;

    // Duck: held crouch keeps it going.
    if (this.duckT > 0) {
      this.duckT -= dt;
      if (frame.crouchHeld && this.duckT < 0.05) this.duckT = 0.05;
    }

    // Vertical, with ride-able tops as ground.
    const prevY = this.y;
    this.groundH = this.supportUnder(prevY);
    if (this.power === 'plane') {
      // Paper airplane: hold a cruising height over everything, ease toward it.
      this.vy = (3.4 - this.y) * 4;
      this.grounded = false;
    }
    // Arms out on the way down: you glide (any time you're falling from a height).
    const glide = !this.grounded && this.vy < 0 && this.arms === 'out' && this.y - this.groundH > 0.5 && this.power !== 'plane';
    if (glide !== this.gliding) {
      this.gliding = glide;
      this.emit({ type: 'glide', on: glide });
      if (glide) this.word('GLIDE!', 'great');
    }
    if (!this.grounded || this.y > this.groundH) {
      const brolly = this.power === 'umbrella' && this.vy < 0;
      this.vy -= TUNE.gravity * (glide ? TUNE.glideGravity : brolly ? 0.25 : this.power === 'plane' ? 0 : 1) * dt;
      if (brolly) this.vy = Math.max(this.vy, -2.2);
      if (glide) this.vy = Math.max(this.vy, -TUNE.glideFall);
      this.y += this.vy * dt;
      this.airT += dt;
      this.grounded = false;
      if (this.y <= this.groundH) {
        this.y = this.groundH;
        const impact = this.vy;
        this.vy = 0;
        this.grounded = true;
        this.airT = 0;
        if (this.gliding) {
          this.gliding = false;
          this.emit({ type: 'glide', on: false });
          this.emit({ type: 'bonus', points: this.award(150), label: 'TOUCHDOWN' });
        }
        this.emit({ type: 'land', vy: impact });
        // Off a roof without gliding: that one hurts.
        if (impact < TUNE.hardLanding) this.hitPlayer('Hard landing');
        if (this.jumpBufferT > 0 && !this.support?.def.spring) this.tryJump();
      }
    } else {
      this.y = this.groundH;
      this.airT = 0;
    }
    this.jumpBufferT = Math.max(0, this.jumpBufferT - dt);
    // Trampolines launch you, whether you land on one or run onto it.
    const spring = this.grounded ? this.support?.def.spring : undefined;
    if (spring) {
      this.vy = spring;
      this.grounded = false;
      this.airT = TUNE.coyote;
      this.emit({ type: 'jump' });
      this.emit({ type: 'bonus', points: this.award(40), label: 'BOING!' });
    }

    this.collide(prevD);
    this.collect();
    this.updatePower(dt);
    const g = this.goal;
    if (g?.met && !this.goalMet) {
      this.goalMet = true;
      this.goalsMet++;
      this.emit({ type: 'goal', label: g.label, points: this.award(1000) });
      this.word('OBJECTIVE COMPLETE', 'great');
    }
    this.updateGrind(dt);

    // Timers and boost.
    this.invulnT = Math.max(0, this.invulnT - dt);
    this.stumbleT = Math.max(0, this.stumbleT - dt);
    if (this.boosting) {
      this.boostT -= dt;
      this.boost = Math.max(0, this.boostT / TUNE.boostTime);
      if (this.boostT <= 0) {
        this.boostT = 0;
        this.boost = 0;
        this.emit({ type: 'boostEnd' });
      }
    }

    if (this.d >= this.track.length) {
      if (this.stageIndex + 1 < this.stages.length) {
        this.transition = transitionBetween(this.stage, this.stages[this.stageIndex + 1]);
        this.setPhase('beam');
        this.emit({ type: 'beam', transition: this.transition });
      } else {
        this.setPhase('finished');
        this.emit({ type: 'finish', score: Math.round(this.score) });
      }
    }
  }

  /** Entrances (hedge, drift, yard) and boss projectiles. */
  private moveObstacles(dt: number) {
    for (const o of this.track.obstacles) {
      if (o.z > this.d + 60) break;
      const enter = o.def.enter;
      if (!enter || o.smashed || o.posed) continue;
      const g = o.z - this.d;
      const home = o.lane * TUNE.laneW;
      if (enter === 'hedge') {
        const side = o.lane === 0 ? 1 : Math.sign(o.lane);
        o.x = home + side * (1 - smooth((40 - g) / 14)) * 6.5;
      } else if (enter === 'drift') {
        o.x = o.from * TUNE.laneW + (home - o.from * TUNE.laneW) * smooth((36 - g) / 16);
      } else {
        const side = o.from < 0 ? -1 : o.from > 0 ? 1 : -1;
        o.x = side * 9 + (home - side * 9) * smooth((34 - g) / 14);
      }
    }
    // Movers join the road about 3.5 s before they meet you, placed so they arrive on time.
    // A convoy joins all at once (one shared timing), so its gaps stay as designed.
    const mv = this.track.movers;
    const v = Math.max(6, this.speed || this.stage.baseSpeed);
    while (mv.length && (mv[0].meet! - this.d) / v < TUNE.moverLead) {
      const first = mv[0];
      const tMeet = (first.meet! - this.d) / v;
      const take = first.group === undefined ? [mv.shift()!] : this.takeGroup(mv, first.group);
      for (const o of take) {
        o.z = o.meet! - o.vz * tMeet;
        this.dyn.push(o);
      }
      if (first.group !== undefined) {
        for (const c of this.takeGroup(this.track.moverCoins, first.group)) {
          c.z = c.meet! - (c.vz ?? 0) * tMeet;
          this.dynCoins.push(c);
        }
      }
    }
    for (const c of this.dynCoins) c.z += (c.vz ?? 0) * dt;
    this.dynCoins = this.dynCoins.filter((c) => c.z > this.d - 10 && !c.taken);
    for (const o of this.dyn) {
      o.z += o.vz * dt;
      // The tell: headlights, horn and chevrons for anything coming at you.
      if (o.vz < 0 && !o.warned && o.meet !== undefined) {
        const tta = (o.z - this.d) / Math.max(1, this.speed - o.vz);
        if (tta < TUNE.warnTime && tta > 0) {
          o.warned = true;
          this.emit({ type: 'incoming', lane: o.lane, kind: o.kind, id: o.id });
        }
      }
    }
    this.dyn = this.dyn.filter((o) => o.z + o.len > this.d - 15);
  }

  private takeGroup<T extends { group?: number }>(list: T[], group: number): T[] {
    const out: T[] = [];
    for (let i = list.length - 1; i >= 0; i--) if (list[i].group === group) out.unshift(...list.splice(i, 1));
    return out;
  }

  private lateral(x: number, half: number): boolean {
    return Math.abs(this.x - x) < half;
  }

  private overlapsZ(o: PlacedObstacle, d = this.d): boolean {
    return d + TUNE.halfDepth > o.z && d - TUNE.halfDepth < o.z + o.len;
  }

  /** Surface height of a platform, ramp or rail under the runner's position (null if none here). */
  private surfaceAt(o: PlacedObstacle): number | null {
    const d = o.def;
    if (!(d.ride || d.ramp) || o.smashed || !this.lateral(o.x, TUNE.hitHalfWidth)) return null;
    if (d.ramp) {
      if (this.d < o.z || this.d > o.z + o.len) return null;
      return o.base + (d.top ?? 0) * ((this.d - o.z) / o.len);
    }
    return this.overlapsZ(o) ? o.base + (d.top ?? 0) : null;
  }

  /** What the runner stands on, if anything other than the floor. */
  support: PlacedObstacle | null = null;
  /** On a rail right now. */
  grinding = false;

  /** Highest surface the runner is over and was above (feet within 0.35 m; ramps are lenient). */
  private supportUnder(prevY: number): number {
    let h = this.boss?.supportAt?.(this, prevY) ?? 0;
    this.support = null;
    const consider = (o: PlacedObstacle) => {
      const top = this.surfaceAt(o);
      if (top === null) return;
      if (prevY >= top - (o.def.ramp ? 0.7 : 0.35) && top >= h) {
        h = top;
        this.support = o;
      }
    };
    for (const o of this.track.obstacles) {
      if (o.z > this.d + 2) break;
      consider(o);
    }
    for (const o of this.dyn) consider(o);
    return h;
  }

  addBoost(amount: number) {
    if (this.boosting) return;
    const was = this.boost;
    this.boost = Math.min(1, this.boost + amount);
    if (was < 1 && this.boost >= 1) this.emit({ type: 'boostReady' });
  }

  private bumpCombo() {
    this.combo++;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    if (this.combo % 25 === 0) this.word(`COMBO ${this.combo}!`, 'great');
  }

  private collide(prevD: number) {
    const h = this.crouching ? TUNE.crouchH : TUNE.standH;
    const check = (o: Obs) => {
      if (o.hit || o.smashed || o.posed) return;
      const end = o.z + o.len;
      // Passed it?
      if (!o.cleared && prevD - TUNE.halfDepth < end && this.d - TUNE.halfDepth >= end) {
        o.cleared = true;
        if (o.def.rescue) {
          this.emit({ type: 'abducted', lane: o.lane, z: o.z });
          return;
        }
        if (o.near) {
          this.bumpCombo();
          const points = this.award(25);
          this.addBoost(TUNE.clearBoost);
          this.emit({ type: 'clear', points });
          if (o.ridden && o.def.slowmo) {
            this.word('SMOOTH!', 'great');
          } else if (o.close) {
            this.closeCalls++;
            const p = this.award(TUNE.closeCall);
            this.emit({ type: 'close', points: p, label: o.def.type === 'high' ? 'LIMBO!' : 'JUST IN TIME!' });
            this.word(o.def.type === 'high' ? 'LIMBO!' : 'JUST IN TIME!', 'great');
          } else if (o.def.clearWord && Math.random() < 0.5) this.word(o.def.clearWord);
        } else if (o.def.type !== 'low' && this.leftLane === o.lane && this.time - this.leftAt < 0.6 && Math.abs(o.x - o.lane * TUNE.laneW) < 0.5) {
          // Stepped out of its lane at the last moment.
          this.closeCalls++;
          this.bumpCombo();
          const p = this.award(TUNE.closeCall);
          this.emit({ type: 'close', points: p, label: 'CLOSE CALL' });
          this.word('CLOSE CALL!', 'great');
        }
        return;
      }
      if (!this.overlapsZ(o) || !this.lateral(o.x, TUNE.hitHalfWidth)) return;
      const d = o.def;
      const base = o.base;
      // Ramps and roofs never hurt: run up a ramp, stand on a roof or run underneath it.
      if (d.ramp || d.roof) {
        if (d.roof && !o.ridden && this.support === o && d.bonus) {
          o.ridden = true;
          const points = this.award(d.bonus);
          this.addBoost(TUNE.clearBoost * 2);
          this.emit({ type: 'bonus', points, label: d.bonusLabel ?? 'BONUS' });
          this.word(d.bonusLabel ?? 'NICE', 'great');
        }
        o.near = this.support === o || o.near;
        return;
      }
      // Only things at your own height can hit you (an AC unit on a bus roof can't hit you on the street).
      if (this.y + h < base + 0.1) return;
      // Run through the beam: you pull the neighbour out.
      if (d.rescue) {
        o.smashed = true;
        this.rescued++;
        this.bumpCombo();
        const points = this.award(250);
        this.emit({ type: 'rescue', points, count: this.rescued, lane: o.lane, z: o.z });
        this.word('NEIGHBOUR SAVED!', 'great');
        return;
      }
      let hit = false;
      if (d.type === 'low') {
        const topA = base + (d.top ?? 0);
        hit = this.y >= base - 0.3 && this.y < topA - 0.05 && !(d.ride && this.y >= topA - 0.35);
      } else if (d.type === 'high') {
        const bottomA = base + (d.bottom ?? 0);
        hit = this.y >= base - 0.3 && this.y + h > bottomA && this.y < bottomA + 1.4;
      } else {
        const top = base + (d.top ?? 99);
        if (d.shield && this.posed('shield', 0.12)) {
          o.smashed = true;
          this.bumpCombo();
          const points = this.award(120);
          this.emit({ type: 'blocked', points, lane: o.lane, z: o.z, y: 1.4 });
          this.word('BLOCKED!', 'great');
          return;
        }
        if ((d.punch || this.power === 'gloves') && this.time - this.lastPunchT < 0.35 && this.punchable(o)) {
          this.smashPunched(o);
          return;
        }
        if (d.slide && this.crouching && this.y < 0.5) {
          o.smashed = true;
          this.bumpCombo();
          this.emit({ type: 'smash', points: this.award(150), label: 'SMASHED' });
          return;
        }
        if (d.stomp && this.y >= top - 0.45) {
          o.smashed = true;
          this.bounce();
          this.bumpCombo();
          if (d.alien) this.popped++;
          const points = this.award(d.stomp.points);
          this.emit({ type: 'stomp', points, label: d.stomp.label, kind: o.kind, quip: d.quips?.[(o.id * 7) % d.quips.length], lane: o.lane, z: o.z, y: o.base + top });
          this.word(d.stomp.label, 'great');
          return;
        }
        if (d.ride && this.y >= top - 0.35) {
          if (!o.ridden) {
            o.ridden = true;
            if (d.bonus) {
              const points = this.award(d.bonus);
              this.addBoost(TUNE.clearBoost * 2);
              this.emit({ type: 'bonus', points, label: d.bonusLabel ?? 'BONUS' });
              if ((d.bonus ?? 0) >= 100) this.word(d.bonusLabel ?? 'NICE', 'great');
            }
          }
        } else hit = this.y < top - 0.05;
      }
      if (d.ride && !o.ridden && d.type === 'low' && this.y >= base + (d.top ?? 0) - 0.35) {
        o.ridden = true;
        if (d.bonus) this.emit({ type: 'bonus', points: this.award(d.bonus), label: d.bonusLabel ?? 'BONUS' });
      }
      if (!hit && d.topple && this.crouching && !o.smashed) {
        o.smashed = true;
        if (d.alien) this.popped++;
        this.bumpCombo();
        const points = this.award(d.topple);
        this.emit({ type: 'stomp', points, label: 'TOPPLED!', kind: o.kind, quip: d.quips?.[(o.id * 7) % (d.quips?.length ?? 1)], lane: o.lane, z: o.z, y: 1 });
        this.word('TOPPLED!', 'great');
        return;
      }
      if (!hit) {
        if (!o.near) {
          o.near = true;
          // How late was the move? A jump/duck right before contact is a close call.
          if (d.type === 'low') o.close = this.time - this.lastJumpT < 0.2 && !o.ridden;
          else if (d.type === 'high') o.close = this.time - this.lastDuckT < 0.22;
        }
        return;
      }
      if (this.boosting || (this.power === 'cart' && d.type === 'low' && !d.ride)) {
        o.smashed = true;
        if (d.alien) this.popped++;
        const points = this.award(50);
        this.emit({ type: 'smash', points, label: this.boosting ? 'SMASH' : 'CART CRASH' });
      } else if (this.invulnT <= 0) {
        o.hit = true;
        this.hitPlayer(d.label);
      }
    };
    for (const o of this.track.obstacles) {
      if (o.z > this.d + 2) break;
      check(o);
    }
    for (const o of this.dyn) check(o);
  }

  private updatePower(dt: number) {
    const h = this.crouching ? TUNE.crouchH : TUNE.standH;
    for (const p of this.track.powers) {
      if (p.z > this.d + 1) break;
      if (p.taken || Math.abs(p.z - this.d) > 1 || !this.lateral(p.lane * TUNE.laneW, TUNE.coinHalfWidth)) continue;
      const c = 0.7 + p.y;
      if (c < this.y - 0.4 || c > this.y + h + 0.4) continue;
      p.taken = true;
      const need = MIMIC[p.kind];
      if (need) {
        // Copy its move to switch it on.
        this.mimic = { kind: p.kind, need, t: TUNE.mimicTime, got: 0 };
        this.emit({ type: 'mimic', step: 'ask', kind: p.kind, need });
        this.word('COPY THE MOVE!', 'boss');
        continue;
      }
      this.startPower(p.kind);
    }
    if (this.mimic) {
      const mm = this.mimic;
      mm.t -= dt;
      if (mm.need === 'punch' ? this.time - this.lastPunchT < dt * 1.5 : this.posed(mm.need, 0.05)) mm.got += mm.need === 'punch' ? 0.2 : dt;
      if (mm.got >= 0.35) {
        this.mimic = null;
        this.emit({ type: 'mimic', step: 'done', kind: mm.kind, need: mm.need });
        this.startPower(mm.kind);
      } else if (mm.t <= 0) {
        this.mimic = null;
        this.emit({ type: 'mimic', step: 'missed', kind: mm.kind, need: mm.need });
        this.word('TOO SLOW', 'bad');
      }
    }
    if (this.power) {
      this.powerT -= dt;
      if (this.powerT <= 0) {
        this.emit({ type: 'powerEnd', kind: this.power });
        this.power = null;
        this.powerT = 0;
      }
    }
  }

  private startPower(kind: PowerKind) {
    {
      if (this.power) this.emit({ type: 'powerEnd', kind: this.power });
      this.power = kind;
      this.powerT = this.powerMax = { umbrella: 10, cart: 7, magnet: 10, suit: 10, plane: 6, mallet: 12, gloves: 12 }[kind];
      this.emit({ type: 'power', kind, seconds: this.powerT });
      this.word({ umbrella: 'BIG UMBRELLA!', cart: 'CART RIDE!', magnet: 'COUPON MAGNET!', suit: 'AGENT SUIT!', plane: 'PAPER AIRPLANE!', mallet: 'AGENCY MALLET!', gloves: 'BOXING GLOVES!' }[kind], 'great');
    }
  }

  private grindT = 0;

  /** Rails pay while you stay on them, and a little speed. */
  private updateGrind(dt: number) {
    const on = this.grounded && !!this.support?.def.grind;
    if (on && !this.grinding) {
      this.grindT = 0;
      this.emit({ type: 'grindStart' });
      this.word('GRIND!', 'great');
    }
    if (!on && this.grinding && this.grindT > 0.4) {
      const points = this.award(Math.round(this.grindT * 60));
      this.bumpCombo();
      this.emit({ type: 'bonus', points, label: `GRIND ${this.grindT.toFixed(1)}s` });
    }
    this.grinding = on;
    if (on) {
      this.grindT += dt;
      this.speed += dt * 2;
    }
  }

  private bossOverT = 0;

  /** End the boss arena here: everything after it moves up to just ahead of you. */
  private closeArena() {
    const t = this.track;
    const from = t.bossEnd;
    const to = this.d + 8;
    const delta = from - to;
    if (delta <= 0) return;
    const shift = <T extends { z: number }>(list: T[]) => list.forEach((o) => o.z >= from - 0.01 && (o.z -= delta));
    shift(t.obstacles);
    shift(t.coins);
    shift(t.specials);
    shift(t.powers);
    shift(t.sections);
    for (const o of t.movers) if (o.meet! >= from) o.meet! -= delta;
    for (const c of t.moverCoins) if (c.meet! >= from) c.meet! -= delta;
    for (const z of t.zones) if (z.from >= from) (z.from -= delta), (z.to -= delta);
    // Leftover boss projectiles and pieces go too.
    this.dyn = this.dyn.filter((o) => o.z < this.d + 2 || o.meet !== undefined);
    t.bossEnd = to;
    t.length -= delta;
  }

  /** Where floor move k of a dance sits (the first is one beat in, so you see it coming). */
  danceStepZ(m: PlacedMoment, k: number): number {
    return m.z + (k + 1) * this.track.beatLen;
  }

  /** Held this pose within `within` seconds? */
  posed(p: Pose, within: number = TUNE.poseWindow): boolean {
    return this.time - this.poseSeen[p] <= within;
  }

  /** Can a punch break this? (Cardboard and cards; with the gloves, almost anything.) */
  private punchable(o: Obs): boolean {
    const d = o.def;
    if (o.smashed || o.hit || o.posed) return false;
    if (d.punch) return true;
    return this.power === 'gloves' && !(d.ride || d.ramp || d.roof || d.rescue || d.vehicle || d.grind);
  }

  private smashPunched(o: Obs) {
    o.smashed = true;
    if (o.def.alien || o.kind === 'decoy') this.popped++;
    this.bumpCombo();
    const points = this.award(o.def.punch ? 150 : 80);
    this.emit({ type: 'stomp', points, label: o.def.punch ? 'POW!' : 'KAPOW!', kind: o.kind, quip: o.def.quips?.[(o.id * 7) % o.def.quips.length], lane: o.lane, z: o.z, y: o.base + 1.2 });
    this.emit({ type: 'punch', hit: true, lane: o.lane, z: o.z });
  }

  /** A punch: the boss first, then whatever's breakable just ahead in your lane. */
  private onPunch() {
    this.lastPunchT = this.time;
    if (this.boss?.onPunch?.(this)) return;
    let best: Obs | null = null;
    const look = (o: Obs) => {
      if (!this.punchable(o) || !this.lateral(o.x, 1.2)) return;
      if (o.z > this.d + TUNE.punchReach || o.z + o.len < this.d - 0.3) return;
      if (o.base > this.y + 1.8 || o.base + (o.def.top ?? 2) < this.y + 0.3) return;
      if (!best || o.z < best.z) best = o;
    };
    for (const o of this.track.obstacles) {
      if (o.z > this.d + TUNE.punchReach) break;
      look(o);
    }
    for (const o of this.dyn) look(o);
    if (best) this.smashPunched(best);
    else this.emit({ type: 'punch', hit: false, lane: this.lane, z: this.d });
  }

  private startMoment(m: PlacedMoment) {
    switch (m.kind) {
      case 'choice': {
        const pick = this.lane;
        this.choices[m.id ?? ''] = pick;
        const label = ((pick < 0 ? m.left : pick > 0 ? m.right : '') ?? '').replace(/\|/g, ' ');
        this.emit({ type: 'choice', id: m.id ?? '', pick, label });
        if (label) this.emit({ type: 'bonus', points: this.award(150), label: label.toUpperCase() });
        break;
      }
      case 'pursuit':
        this.pursuit = { m, gap: TUNE.pursuitGap, close: false, caught: 0 };
        this.emit({ type: 'pursuit', step: 'start', who: m.who ?? 'mower' });
        this.word(m.who === 'cat' ? 'RUN!' : 'SPRINT!', 'boss');
        break;
      case 'lava':
        this.lava = { m, step: -1, burned: false };
        this.emit({ type: 'lava', step: 'start' });
        this.word('THE FLOOR IS LAVA!', 'boss');
        break;
      case 'dance':
        this.dance = { m, idx: 0, streak: 0, hits: 0 };
        break;
      case 'pose':
        break;
    }
  }

  /** Pose gates, chases, the lava floor and floor moves, every frame. */
  private updateMoves(dt: number, prevD: number, frame: ActionFrame) {
    // Pose gates: when you reach the wall, you either fit through or you don't.
    for (const g of this.gates) {
      if (g.done || g.z > this.d || g.z <= prevD - 0.01) continue;
      g.done = true;
      g.ok = this.posed(g.pose);
      this.emit({ type: 'gate', ok: g.ok, pose: g.pose, who: g.who, label: g.label, id: g.id });
      if (g.ok) {
        this.bumpCombo();
        this.emit({ type: 'bonus', points: this.award(250), label: g.label });
        this.word(g.label, 'great');
      } else this.hitPlayer(g.who === 'laser' ? 'Spotted by the scanner' : 'Wrong shape');
    }
    this.gates = this.gates.filter((g) => !g.done || g.z > this.d - 40);

    const pu = this.pursuit;
    if (pu) {
      const chaseV = this.cruise * TUNE.pursuitSpeed;
      pu.gap = Math.min(TUNE.pursuitGap + 6, pu.gap + (this.speed - chaseV) * dt);
      if (pu.gap < 6 && !pu.close) {
        pu.close = true;
        this.emit({ type: 'pursuit', step: 'close', who: pu.m.who ?? 'mower' });
      } else if (pu.gap > 9) pu.close = false;
      if (pu.gap < TUNE.catchGap) {
        pu.caught++;
        pu.gap = 10;
        this.emit({ type: 'pursuit', step: 'caught', who: pu.m.who ?? 'mower' });
        this.hitPlayer(pu.m.who === 'cat' ? 'Swatted by the cat' : 'Runaway mower');
      }
      if (this.d >= pu.m.end) {
        this.pursuit = null;
        this.emit({ type: 'pursuit', step: 'escaped', who: pu.m.who ?? 'mower' });
        this.emit({ type: 'bonus', points: this.award(pu.caught ? 150 : 450), label: pu.caught ? 'GOT AWAY' : 'OUTRAN IT!' });
      }
    }

    const lv = this.lava;
    if (lv) {
      const bl = this.track.beatLen * (lv.m.rate ?? 2);
      const lanes = lv.m.lanes ?? [];
      const i = Math.floor((this.d - lv.m.z) / bl);
      if (this.d >= lv.m.end || i >= lanes.length) {
        this.lava = null;
        this.emit({ type: 'lava', step: 'end' });
        this.emit({ type: 'bonus', points: this.award(300), label: 'NOT EVEN WARM' });
      } else {
        if (i !== lv.step) {
          if (lv.step >= 0 && !lv.burned) this.emit({ type: 'bonus', points: this.award(40), label: 'HOT FOOT' });
          lv.step = i;
          lv.burned = false;
          this.emit({ type: 'lava', step: 'switch' });
        }
        const into = this.d - lv.m.z - i * bl;
        const grace = TUNE.lavaGrace * this.track.beatLen;
        const onFloor = this.grounded && !this.support && this.y < 0.05;
        // Safe: the step's blue lane, or (stepping across early) the next step's.
        const safe = this.lane === lanes[i] || into < grace || (bl - into < Math.min(bl / 2, this.track.beatLen) && this.lane === lanes[i + 1]);
        if (onFloor && !safe && !lv.burned && this.invulnT <= 0) {
          lv.burned = true;
          this.emit({ type: 'lava', step: 'burn' });
          this.hitPlayer('The floor is lava');
        }
      }
    }

    const dn = this.dance;
    if (dn) {
      const steps = dn.m.steps ?? '';
      const w = TUNE.danceWindow * this.track.beatLen;
      // What you did this frame, as floor-move letters.
      const did = new Set<string>();
      const letter: Record<string, string> = { laneLeft: 'L', laneRight: 'R', jump: 'J', crouch: 'C', punch: 'P', boost: 'U' };
      for (const e of frame.events) did.add(letter[e.action]);
      if (this.arms === 'up') did.add('U');
      if (this.arms === 'out') did.add('O');
      if (this.arms === 'shield') did.add('S');
      while (dn.idx < steps.length) {
        const mv = steps[dn.idx];
        const z = this.danceStepZ(dn.m, dn.idx);
        if (mv === '.') {
          if (this.d > z) {
            dn.idx++;
            continue;
          }
          break;
        }
        if (this.d >= z - w && did.has(mv)) {
          dn.idx++;
          dn.streak++;
          dn.hits++;
          (dn.m.results ??= [])[dn.idx - 1] = true;
          this.bumpCombo();
          const points = this.award(40 * Math.min(8, dn.streak));
          this.emit({ type: 'beatStep', ok: true, streak: dn.streak, move: mv, points });
          // One action answers one move.
          did.clear();
          continue;
        }
        if (this.d > z + w) {
          (dn.m.results ??= [])[dn.idx] = false;
          dn.idx++;
          dn.streak = 0;
          this.emit({ type: 'beatStep', ok: false, streak: 0, move: mv, points: 0 });
          continue;
        }
        break;
      }
      if (dn.idx >= steps.length) {
        this.dance = null;
        const total = steps.replace(/\./g, '').length;
        this.emit({ type: 'danceEnd', hits: dn.hits, total });
        if (dn.hits === total) this.emit({ type: 'bonus', points: this.award(500), label: 'FLAWLESS!' });
      }
    }
  }

  /** Seconds the current transition takes (shrink: about; it ends at the door). */
  get transitionTime(): number {
    return this.transition === 'shrink' ? TUNE.doorDist / this.stage.baseSpeed : this.transition === 'grow' ? 2.6 : 1.4;
  }

  /** 0..1 through the current transition. */
  get transitionProgress(): number {
    if (this.phase !== 'beam') return 0;
    if (this.transition === 'shrink') return Math.min(1, (this.d - this.track.length) / TUNE.doorDist);
    return Math.min(1, this.phaseTime / this.transitionTime);
  }

  /** The section you're in. */
  get section() {
    return this.track.sections[Math.max(0, this.sectionIdx - 1)];
  }

  /** Who is chasing you on this stage. */
  get chaserName(): string {
    return this.stage.setting === 'outdoor' ? 'The Late Fee' : 'The Robo-Vac';
  }

  /**
   * Take a hit (also used by bosses). No lives: a hit is a stumble and the
   * chaser closes in; a second stumble while it's still on you means you're
   * caught, which costs points and your combo, and then you run on.
   * Returns false while invulnerable or boosting.
   */
  hitPlayer(label: string): boolean {
    if (this.invulnT > 0 || this.boosting || this.caughtT > 0) return false;
    this.duckT = 0;
    if (this.chase > 0 && this.time - this.lastStumbleT < TUNE.catchWindow && this.power !== 'suit') {
      this.caught();
      return true;
    }
    this.stumbles++;
    this.lastStumbleT = this.time;
    this.chase = 1;
    this.combo = Math.floor(this.combo / 2);
    this.score = Math.max(0, this.score - TUNE.stumblePenalty);
    this.invulnT = TUNE.invuln;
    this.stumbleT = TUNE.stumble;
    if (this.grounded) {
      // A little bump up off the ground.
      this.vy = 5;
      this.grounded = false;
    }
    this.emit({ type: 'hit', label, chaser: this.chaserName });
    return true;
  }

  /** The score cost of keeping going after being caught in an endless run. */
  get keepGoingCost(): number {
    return Math.max(500, Math.round(this.score * 0.2));
  }

  /** Endless: pay the cost and run on from where you were caught. */
  keepGoing() {
    if (this.phase !== 'over') return;
    this.score = Math.max(0, this.score - this.keepGoingCost);
    this.chase = 0;
    this.invulnT = 2.5;
    this.speed = this.cruise * 0.6;
    this.setPhase('running');
    this.emit({ type: 'released' });
  }

  /** A boss (the Bills) caught you directly. */
  catchPlayer() {
    if (this.caughtT > 0 || this.invulnT > 0 || this.power === 'suit') return;
    this.caught();
  }

  private caught() {
    this.timesCaught++;
    const penalty = Math.max(200, Math.min(2000, Math.round(this.score * 0.05)));
    this.score = Math.max(0, this.score - penalty);
    this.combo = 0;
    if (!this.boosting) this.boost = 0;
    this.caughtT = TUNE.caughtTime;
    this.stumbleT = 0;
    this.emit({ type: 'caught', penalty, chaser: this.chaserName });
  }

  private collect() {
    const h = this.crouching ? TUNE.crouchH : TUNE.standH;
    const half = this.boosting || this.power === 'magnet' ? TUNE.magnetHalfWidth : TUNE.coinHalfWidth;
    const reach = (c: { lane: Lane; z: number; y: number; taken: boolean }, magnet: boolean) => {
      if (c.taken || Math.abs(c.z - this.d) > 0.9 || !this.lateral(c.lane * TUNE.laneW, magnet ? half : TUNE.coinHalfWidth)) return false;
      const center = 0.7 + c.y;
      return (magnet && (this.boosting || this.power === 'magnet')) || (center >= this.y - 0.3 && center <= this.y + h + 0.3);
    };
    for (const c of [...this.track.coins.filter((x) => x.z <= this.d + 1 && x.z >= this.d - 1), ...this.dynCoins]) {
      if (!reach(c, true)) continue;
      c.taken = true;
      this.coins++;
      this.bumpCombo();
      const points = this.award(10);
      this.addBoost(TUNE.coinBoost);
      this.emit({ type: 'coin', points, lane: c.lane, z: c.z, y: c.y });
    }
    for (const c of this.track.specials) {
      if (c.z > this.d + 1) break;
      if (c.z < this.d - 1 || !reach(c, false)) continue;
      c.taken = true;
      this.specials++;
      const points = this.award(TUNE.specialPoints);
      this.addBoost(0.25);
      this.emit({ type: 'special', points, name: this.stage.specialName, count: this.specials, total: this.specialsTotal, lane: c.lane, z: c.z, y: c.y });
      this.word(`${this.stage.specialName.toUpperCase()} ${this.specials}/${this.specialsTotal}`, 'great');
    }
  }
}
