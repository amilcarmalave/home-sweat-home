import type { ActionFrame, GameActionEvent } from '../input/actions';
import { STAGES, buildTrack, type Lane, type PlacedObstacle, type StageDef, type Track } from './content';

/** Tuning. Same at both sizes: only the art scales. */
export const TUNE = {
  laneW: 2.1,
  gravity: 32,
  jumpV: 11, // peak ≈ 1.9 m, ≈ 0.69 s in the air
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
  hearts: 3,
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
} as const;

export type Phase = 'countdown' | 'running' | 'beam' | 'failed' | 'finished';

export type GameEvent =
  | { type: 'coin'; points: number }
  | { type: 'clear'; points: number }
  | { type: 'bonus'; points: number; label: string }
  | { type: 'smash'; points: number; label: string }
  | { type: 'hit'; label: string; hearts: number }
  | { type: 'jump' }
  | { type: 'land' }
  | { type: 'boostReady' }
  | { type: 'boostStart' }
  | { type: 'boostEnd' }
  | { type: 'beam' }
  | { type: 'stage'; index: number; stage: StageDef }
  | { type: 'fail' }
  | { type: 'finish'; score: number };

export interface SimOptions {
  seed?: number;
  stages?: StageDef[];
  startStage?: number;
}

export class RunnerSim {
  readonly stages: StageDef[];
  readonly seed: number;
  stageIndex = 0;
  track!: Track;
  phase: Phase = 'countdown';
  phaseTime = 0;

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

  hearts: number = TUNE.hearts;
  score = 0;
  stageStartScore = 0;
  combo = 0;
  bestCombo = 0;
  coins = 0;
  boost = 0;
  boostT = 0;
  invulnT = 0;
  stumbleT = 0;
  effort = 0;
  time = 0;
  private lastAbsLane: Lane | null = null;
  private events: GameEvent[] = [];
  /** Recent actions for the dev overlay. */
  readonly actionLog: GameActionEvent[] = [];

  constructor(opts: SimOptions = {}) {
    this.stages = opts.stages ?? STAGES;
    this.seed = opts.seed ?? 1;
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
    return this.comboMult * (this.boosting ? 2 : 1) * (1 + 0.5 * this.effort);
  }

  /** Stage progress 0..1. */
  get progress(): number {
    return Math.min(1, this.d / this.stage.length);
  }

  drainEvents(): GameEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  private emit(e: GameEvent) {
    this.events.push(e);
  }

  private loadStage(i: number) {
    this.stageIndex = i;
    this.track = buildTrack(this.stages[i], this.seed + i * 101);
    this.d = 0;
    this.lane = 0;
    this.x = 0;
    this.y = 0;
    this.vy = 0;
    this.grounded = true;
    this.groundH = 0;
    this.duckT = 0;
    this.hearts = TUNE.hearts;
    this.invulnT = 0;
    this.stumbleT = 0;
    this.stageStartScore = this.score;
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
      case 'beam':
        this.speed *= Math.pow(0.15, dt);
        this.d += this.speed * dt;
        if (this.phaseTime >= TUNE.beamTime) {
          this.loadStage(this.stageIndex + 1);
          // Dropped in from the beam: fall onto the floor, then run.
          this.y = 5;
          this.grounded = false;
          this.speed = this.stage.baseSpeed;
          this.setPhase('running');
        }
        return;
      case 'failed':
      case 'finished':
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
    if (a === 'laneLeft') this.lane = Math.max(-1, this.lane - 1) as Lane;
    else if (a === 'laneRight') this.lane = Math.min(1, this.lane + 1) as Lane;
  }

  private applyAbsLane(lane: Lane | null) {
    if (lane !== null && lane !== this.lastAbsLane) this.lane = lane;
    this.lastAbsLane = lane;
  }

  private moveSideways(dt: number) {
    const tx = this.lane * TUNE.laneW;
    this.x += (tx - this.x) * Math.min(1, dt * 16);
  }

  private tryJump(): boolean {
    if (this.grounded || this.airT < TUNE.coyote) {
      this.vy = TUNE.jumpV;
      this.grounded = false;
      this.airT = TUNE.coyote;
      this.duckT = 0;
      this.jumpBufferT = 0;
      this.emit({ type: 'jump' });
      return true;
    }
    return false;
  }

  private run(dt: number, frame: ActionFrame) {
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
          this.duckT = TUNE.duckMin;
          if (!this.grounded) this.vy = Math.min(this.vy, TUNE.fastFallV);
          break;
        case 'boost':
          if (this.boost >= 1 && !this.boosting) {
            this.boostT = TUNE.boostTime;
            this.emit({ type: 'boostStart' });
          }
          break;
      }
    }
    this.applyAbsLane(frame.lane);

    // Speed.
    const s = this.stage;
    let target = s.baseSpeed * (1 + TUNE.effortSpeed * this.effort);
    if (this.boosting) target *= TUNE.boostSpeed;
    if (this.stumbleT > 0) target *= 0.55;
    this.speed += (target - this.speed) * Math.min(1, dt * 4);
    const prevD = this.d;
    this.d += this.speed * dt;
    this.score += this.speed * dt * 0.5 * (1 + this.effort);

    this.moveSideways(dt);

    // Duck: held crouch keeps it going.
    if (this.duckT > 0) {
      this.duckT -= dt;
      if (frame.crouchHeld && this.duckT < 0.05) this.duckT = 0.05;
    }

    // Vertical, with ride-able tops as ground.
    const prevY = this.y;
    this.groundH = this.supportUnder(prevY);
    if (!this.grounded || this.y > this.groundH) {
      this.vy -= TUNE.gravity * dt;
      this.y += this.vy * dt;
      this.airT += dt;
      this.grounded = false;
      if (this.y <= this.groundH) {
        this.y = this.groundH;
        this.vy = 0;
        this.grounded = true;
        this.airT = 0;
        this.emit({ type: 'land' });
        if (this.jumpBufferT > 0) this.tryJump();
      }
    } else {
      this.y = this.groundH;
      this.airT = 0;
    }
    this.jumpBufferT = Math.max(0, this.jumpBufferT - dt);

    this.collide(prevD);
    this.collect();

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

    if (this.d >= s.length) {
      if (this.stageIndex + 1 < this.stages.length) {
        this.setPhase('beam');
        this.emit({ type: 'beam' });
      } else {
        this.setPhase('finished');
        this.emit({ type: 'finish', score: Math.round(this.score) });
      }
    }
  }

  private lateral(o: { lane: Lane }, half: number): boolean {
    return Math.abs(this.x - o.lane * TUNE.laneW) < half;
  }

  private overlapsZ(o: PlacedObstacle, d = this.d): boolean {
    return d + TUNE.halfDepth > o.z && d - TUNE.halfDepth < o.z + o.def.len;
  }

  /** Highest ride-able top the runner is over and was above (feet within 0.35 m). */
  private supportUnder(prevY: number): number {
    let h = 0;
    for (const o of this.track.obstacles) {
      if (o.z > this.d + 2) break;
      if (!o.def.ride || o.smashed || !this.overlapsZ(o) || !this.lateral(o, TUNE.hitHalfWidth)) continue;
      const top = o.def.top ?? 0;
      if (prevY >= top - 0.35) h = Math.max(h, top);
    }
    return h;
  }

  private addBoost(amount: number) {
    if (this.boosting) return;
    const was = this.boost;
    this.boost = Math.min(1, this.boost + amount);
    if (was < 1 && this.boost >= 1) this.emit({ type: 'boostReady' });
  }

  private collide(prevD: number) {
    const h = this.crouching ? TUNE.crouchH : TUNE.standH;
    for (const o of this.track.obstacles) {
      if (o.z > this.d + 2) break;
      const end = o.z + o.def.len;
      if (o.hit || o.smashed) continue;
      // Passed it cleanly?
      if (!o.cleared && prevD - TUNE.halfDepth < end && this.d - TUNE.halfDepth >= end) {
        if ((o as PlacedObstacle & { near?: boolean }).near) {
          o.cleared = true;
          this.combo++;
          this.bestCombo = Math.max(this.bestCombo, this.combo);
          const points = Math.round(25 * this.mult);
          this.score += points;
          this.addBoost(TUNE.clearBoost);
          this.emit({ type: 'clear', points });
        }
        continue;
      }
      if (!this.overlapsZ(o) || !this.lateral(o, TUNE.hitHalfWidth)) continue;
      const d = o.def;
      let hit = false;
      if (d.type === 'low') hit = this.y < (d.top ?? 0) - 0.05;
      else if (d.type === 'high') hit = this.y + h > (d.bottom ?? 0);
      else {
        const top = d.top ?? 99;
        if (d.ride && this.y >= top - 0.35) {
          if (!o.ridden) {
            o.ridden = true;
            const points = Math.round((d.bonus ?? 0) * this.mult);
            this.score += points;
            this.addBoost(TUNE.clearBoost * 2);
            this.emit({ type: 'bonus', points, label: d.bonusLabel ?? 'BONUS' });
          }
        } else hit = this.y < top - 0.05;
      }
      if (!hit) {
        (o as PlacedObstacle & { near?: boolean }).near = true;
        continue;
      }
      if (this.boosting) {
        o.smashed = true;
        const points = Math.round(50 * this.mult);
        this.score += points;
        this.emit({ type: 'smash', points, label: 'SMASH' });
      } else if (this.invulnT <= 0) {
        o.hit = true;
        this.onHit(d.label);
      }
    }
  }

  private onHit(label: string) {
    this.hearts--;
    this.combo = 0;
    this.score = Math.max(this.stageStartScore, this.score - TUNE.hitPenalty);
    this.invulnT = TUNE.invuln;
    this.stumbleT = TUNE.stumble;
    this.duckT = 0;
    this.emit({ type: 'hit', label, hearts: this.hearts });
    if (this.hearts <= 0) {
      this.setPhase('failed');
      this.emit({ type: 'fail' });
    }
  }

  private collect() {
    const h = this.crouching ? TUNE.crouchH : TUNE.standH;
    const half = this.boosting ? TUNE.magnetHalfWidth : TUNE.coinHalfWidth;
    for (const c of this.track.coins) {
      if (c.z > this.d + 1) break;
      if (c.taken || c.z < this.d - 1) continue;
      if (Math.abs(c.z - this.d) > 0.9 || !this.lateral(c, half)) continue;
      const center = 0.7 + c.y;
      if (!this.boosting && (center < this.y - 0.3 || center > this.y + h + 0.3)) continue;
      c.taken = true;
      this.coins++;
      this.combo++;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      const points = Math.round(10 * this.mult);
      this.score += points;
      this.addBoost(TUNE.coinBoost);
      this.emit({ type: 'coin', points });
    }
  }
}
