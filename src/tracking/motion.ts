import type { ActionEvent } from '../input/types';
import type { Calibration } from './calibration';
import type { DetectorConfig } from './config';
import { LM, ankleCenter, hipCenter, torsoLength, type PoseFrame } from './pose';

interface Sample {
  t: number;
  hipY: number;
  ankleY: number;
  ankleLY: number;
  ankleRY: number;
}

const VELOCITY_WINDOW_MS = 100;
const HISTORY_MS = 600;
/** Each foot's floor level = its lowest point (largest y) over this window. */
const FLOOR_WINDOW_MS = 500;
/** Re-arm after this long without vertical motion even if the feet landed elsewhere. */
const SETTLED_REARM_MS = 300;

/**
 * Time-based motion detection: jumps (on takeoff) and running-in-place pace.
 * Uses timestamps rather than frame counts, so it works at any frame rate.
 */
export class MotionTracker {
  private readonly cal: Calibration;
  private readonly cfg: DetectorConfig;
  private history: Sample[] = [];
  private armed = true;
  private preJumpAnkleY = 0;
  private settledSince: number | null = null;
  private kneeUp: Record<'L' | 'R', boolean> = { L: false, R: false };
  private lastLiftSide: 'L' | 'R' | null = null;
  private steps: number[] = [];

  constructor(cal: Calibration, cfg: DetectorConfig) {
    this.cal = cal;
    this.cfg = cfg;
  }

  update(f: PoseFrame, armsUp: boolean): ActionEvent[] {
    const last = this.history.at(-1);
    if (last && f.t - last.t > this.cfg.maxFrameGapMs) this.reset();

    const sample: Sample = {
      t: f.t,
      hipY: hipCenter(f).y,
      ankleY: ankleCenter(f).y,
      ankleLY: f.landmarks[LM.L_ANKLE].y,
      ankleRY: f.landmarks[LM.R_ANKLE].y,
    };
    const ref = this.referenceSample(f.t);
    this.history.push(sample);
    this.history = this.history.filter((s) => f.t - s.t <= HISTORY_MS);

    this.trackKnees(f);
    return ref ? this.detectJump(sample, ref, armsUp) : [];
  }

  /** Oldest sample within the velocity window, else the most recent one. */
  private referenceSample(now: number): Sample | undefined {
    return this.history.find((s) => now - s.t <= VELOCITY_WINDOW_MS) ?? this.history.at(-1);
  }

  private detectJump(s: Sample, ref: Sample, armsUp: boolean): ActionEvent[] {
    const dt = (s.t - ref.t) / 1000;
    if (dt <= 0) return [];
    // Upward velocity is positive (y grows downward), in torso lengths per second.
    const hipUp = (ref.hipY - s.hipY) / dt / this.cal.torsoLen;
    const ankleUp = (ref.ankleY - s.ankleY) / dt / this.cal.torsoLen;
    // Both feet must leave together: jogging lifts one foot at a time.
    const slowerFootUp =
      Math.min(ref.ankleLY - s.ankleLY, ref.ankleRY - s.ankleRY) / dt / this.cal.torsoLen;
    // ...and both must actually be off their recent floor level (a jogger's planted foot never is).
    const recent = this.history.filter((h) => s.t - h.t <= FLOOR_WINDOW_MS);
    const floorL = Math.max(...recent.map((h) => h.ankleLY));
    const floorR = Math.max(...recent.map((h) => h.ankleRY));
    const lowerFootLift = Math.min(floorL - s.ankleLY, floorR - s.ankleRY) / this.cal.torsoLen;

    if (this.armed) {
      if (
        hipUp >= this.cfg.jumpHipVelTorsoPerSec &&
        slowerFootUp >= this.cfg.jumpAnkleVelTorsoPerSec &&
        lowerFootLift >= this.cfg.jumpLiftTorso
      ) {
        this.armed = false;
        this.preJumpAnkleY = ref.ankleY;
        return [{ type: 'jump', big: armsUp, t: s.t }];
      }
      return [];
    }

    const still =
      Math.abs(hipUp) < 0.25 * this.cfg.jumpHipVelTorsoPerSec &&
      Math.abs(ankleUp) < 0.25 * this.cfg.jumpAnkleVelTorsoPerSec;
    if (!still) {
      this.settledSince = null;
      return [];
    }
    this.settledSince ??= s.t;
    const backOnFloor = Math.abs(s.ankleY - this.preJumpAnkleY) <= this.cfg.jumpRearmTorso * this.cal.torsoLen;
    if (backOnFloor || s.t - this.settledSince >= SETTLED_REARM_MS) {
      this.armed = true;
      this.settledSince = null;
    }
    return [];
  }

  private trackKnees(f: PoseFrame): void {
    // Knee-to-hip gap in live torso lengths: a jump (whole body rising) is not a lift,
    // and moving closer to or farther from the camera does not change the threshold.
    const liftGap = (this.cal.kneeY - this.cal.hipY) / this.cal.torsoLen - this.cfg.kneeLiftTorso;
    const hipY = hipCenter(f).y;
    const torso = Math.max(torsoLength(f), 1e-6);
    const up = {
      L: (f.landmarks[LM.L_KNEE].y - hipY) / torso < liftGap,
      R: (f.landmarks[LM.R_KNEE].y - hipY) / torso < liftGap,
    };
    // Running = one knee up while the other is down. Both up together is a crouch or a tuck.
    for (const side of ['L', 'R'] as const) {
      const other = side === 'L' ? 'R' : 'L';
      if (up[side] && !this.kneeUp[side] && !up[other]) {
        if (this.lastLiftSide && this.lastLiftSide !== side) this.steps.push(f.t);
        this.lastLiftSide = side;
      }
    }
    this.kneeUp = up;
  }

  runPace(now: number): number {
    this.steps = this.steps.filter((t) => now - t <= this.cfg.paceWindowMs);
    const perSec = this.steps.length / (this.cfg.paceWindowMs / 1000);
    return Math.min(1, Math.max(0, perSec / this.cfg.fullPaceStepsPerSec));
  }

  reset(): void {
    this.history = [];
    this.armed = true;
    this.settledSince = null;
    this.kneeUp = { L: false, R: false };
    this.lastLiftSide = null;
  }
}
