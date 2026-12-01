/**
 * Game actions: the one input contract the runner game reads.
 *
 * Every input device is an adapter that turns its own signals into these
 * actions — keyboard, touch swipes, and (later) the camera tracker via
 * `ControllerActionSource`, which wraps any `Controller` from `./types`.
 * Names follow the tracking code where it has one (`laneLeft`/`laneRight`
 * from the guided session, `jump`, `crouch`), plus `boost`.
 */

export type GameAction = 'laneLeft' | 'laneRight' | 'jump' | 'crouch' | 'boost' | 'punch';

export const GAME_ACTIONS: readonly GameAction[] = ['laneLeft', 'laneRight', 'jump', 'crouch', 'boost', 'punch'];

/**
 * What the arms are doing right now (held): up over the head, straight out to the
 * sides (glide, T-pose), or forearms together in front of the face (shield).
 */
export type ArmPose = 'up' | 'out' | 'shield';

export interface GameActionEvent {
  action: GameAction;
  /** performance.now() time the input happened. */
  t: number;
  /** Adapter id, e.g. 'keyboard', 'touch', 'camera'. */
  source: string;
}

/** What the game reads once per frame. */
export interface ActionFrame {
  /** Discrete actions since the last poll, oldest first. */
  events: GameActionEvent[];
  /** Crouch is being held (keeps a duck going past its minimum length). */
  crouchHeld: boolean;
  /** 0..1 effort / intensity (running in place, tapping rate). */
  effort: number;
  /**
   * Absolute lane (-1 left, 0 middle, +1 right) for sources that know where
   * the player stands (the camera). null = this source only sends steps.
   */
  lane: -1 | 0 | 1 | null;
  /** False when a source has lost the player (game may pause). */
  tracked: boolean;
  /** The arm pose being held, if the source knows one. */
  arms?: ArmPose | null;
}

export interface ActionSource {
  readonly id: string;
  poll(now: number): ActionFrame;
  dispose(): void;
}

export function emptyFrame(): ActionFrame {
  return { events: [], crouchHeld: false, effort: 0, lane: null, tracked: true, arms: null };
}

/**
 * Tracks an "activity" effort for sources with no real effort signal:
 * each input adds a bump that decays, so mashing moves reads as effort.
 */
export class ActivityEffort {
  private value = 0;
  private last = 0;

  constructor(
    private readonly bump = 0.18,
    /** Fraction lost per second. */
    private readonly decayPerSec = 0.55,
  ) {}

  hit(now: number): void {
    this.read(now);
    this.value = Math.min(1, this.value + this.bump);
  }

  read(now: number): number {
    if (this.last) {
      const dt = Math.max(0, (now - this.last) / 1000);
      this.value *= Math.pow(1 - this.decayPerSec, dt);
    }
    this.last = now;
    return this.value;
  }
}

/** Merges several sources into one frame. */
export class ActionHub implements ActionSource {
  readonly id = 'hub';
  private readonly sources: ActionSource[] = [];
  /** Last merged frame, for the dev overlay. */
  last: ActionFrame = emptyFrame();

  add(source: ActionSource): this {
    this.sources.push(source);
    return this;
  }

  remove(id: string): void {
    const i = this.sources.findIndex((s) => s.id === id);
    if (i >= 0) this.sources.splice(i, 1)[0].dispose();
  }

  get sourceIds(): string[] {
    return this.sources.map((s) => s.id);
  }

  poll(now: number): ActionFrame {
    const out = emptyFrame();
    for (const s of this.sources) {
      const f = s.poll(now);
      out.events.push(...f.events);
      out.crouchHeld ||= f.crouchHeld;
      out.effort = Math.max(out.effort, f.effort);
      if (f.lane !== null) out.lane = f.lane;
      if (f.arms) out.arms ??= f.arms;
      out.tracked &&= f.tracked;
    }
    out.events.sort((a, b) => a.t - b.t);
    this.last = out;
    return out;
  }

  dispose(): void {
    for (const s of this.sources) s.dispose();
    this.sources.length = 0;
  }
}
