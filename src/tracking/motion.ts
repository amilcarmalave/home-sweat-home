import type { ActionEvent, RunState } from '../input/types';
import type { Calibration } from './calibration';
import type { DetectorConfig } from './config';
import { LM, hipCenter, torsoLength, type PoseFrame } from './pose';

interface Sample {
  t: number;
  hipY: number;
}

interface WristSample {
  t: number;
  L: { z: number; y: number };
  R: { z: number; y: number };
}

const VELOCITY_WINDOW_MS = 100;
const HISTORY_MS = 300;
/** Re-arm after this long without vertical motion even if the player landed elsewhere. */
const SETTLED_REARM_MS = 300;
/** How quickly the standing-height baseline follows slow drift (moving closer/farther). */
const BASELINE_FOLLOW = 0.05;
const BASELINE_STILL_TORSO_PER_SEC = 0.3;
const BASELINE_BAND_TORSO = 0.15;

/**
 * Time-based motion: jumps (on takeoff, judged from the hips) and running in
 * place (steps from alternating knee lifts or hip bounces). Any frame rate.
 */
export class MotionTracker {
  private readonly cal: Calibration;
  private readonly cfg: DetectorConfig;
  private history: Sample[] = [];
  private armed = true;
  private settledSince: number | null = null;
  /** Standing hip height (image y), following slow drift. */
  private baselineY: number;
  private kneeUp: Record<'L' | 'R', boolean> = { L: false, R: false };
  private lastLiftSide: 'L' | 'R' | null = null;
  private kneeSteps: number[] = [];
  private bounceSteps: number[] = [];
  private bounceDir: 'up' | 'down' | null = null;
  private bounceExtreme = 0;
  private bounceTrough = 0;
  private wrists: WristSample[] = [];
  private lastPunchT = -Infinity;

  constructor(cal: Calibration, cfg: DetectorConfig) {
    this.cal = cal;
    this.cfg = cfg;
    this.baselineY = cal.hipY;
  }

  update(f: PoseFrame, armsUp: boolean): ActionEvent[] {
    const last = this.history.at(-1);
    if (last && f.t - last.t > this.cfg.maxFrameGapMs) this.reset();

    const sample: Sample = { t: f.t, hipY: hipCenter(f).y };
    const ref = this.history.find((s) => f.t - s.t <= VELOCITY_WINDOW_MS) ?? this.history.at(-1);
    this.history.push(sample);
    this.history = this.history.filter((s) => f.t - s.t <= HISTORY_MS);

    this.trackKnees(f);
    this.trackBounce(sample);
    if (!ref) return [];
    const dt = (sample.t - ref.t) / 1000;
    if (dt <= 0) return [];
    // Torso lengths per second; upward is positive (image y grows downward).
    const hipUp = (ref.hipY - sample.hipY) / dt / this.cal.torsoLen;
    const events = this.detectJump(sample, hipUp, armsUp);
    this.followBaseline(sample, hipUp);
    events.push(...this.detectPunch(f));
    return events;
  }

  /**
   * Punch: one wrist driven toward the camera — MediaPipe depth (z, more negative =
   * closer) relative to the shoulders drops fast and far, with the wrist at chest
   * height. Either hand; one punch per cooldown.
   */
  private detectPunch(f: PoseFrame): ActionEvent[] {
    const lm = f.landmarks;
    const shoulderZ = (lm[LM.L_SHOULDER].z + lm[LM.R_SHOULDER].z) / 2;
    const shoulderY = (lm[LM.L_SHOULDER].y + lm[LM.R_SHOULDER].y) / 2;
    const hipY = hipCenter(f).y;
    const w: WristSample = {
      t: f.t,
      L: { z: lm[LM.L_WRIST].z - shoulderZ, y: lm[LM.L_WRIST].y },
      R: { z: lm[LM.R_WRIST].z - shoulderZ, y: lm[LM.R_WRIST].y },
    };
    const ref = this.wrists.find((s) => f.t - s.t <= VELOCITY_WINDOW_MS) ?? this.wrists.at(-1);
    this.wrists.push(w);
    this.wrists = this.wrists.filter((s) => f.t - s.t <= HISTORY_MS);
    if (!ref || f.t - this.lastPunchT < this.cfg.punchCooldownMs) return [];
    const dt = (f.t - ref.t) / 1000;
    if (dt <= 0) return [];

    const T = this.cal.torsoLen;
    for (const hand of ['L', 'R'] as const) {
      const now = w[hand];
      const forwardSpeed = (ref[hand].z - now.z) / dt / T;
      const mostBack = Math.max(...this.wrists.map((s) => s[hand].z));
      const travelled = (mostBack - now.z) / T;
      const chestHeight = now.y > shoulderY - 0.2 * T && now.y < hipY;
      if (chestHeight && forwardSpeed >= this.cfg.punchVelTorsoPerSec && travelled >= this.cfg.punchDepthTorso) {
        this.lastPunchT = f.t;
        return [{ type: 'punch', hand, t: f.t }];
      }
    }
    return [];
  }

  private detectJump(s: Sample, hipUp: number, armsUp: boolean): ActionEvent[] {
    const aboveStanding = (this.baselineY - s.hipY) / this.cal.torsoLen;
    if (this.armed) {
      if (hipUp >= this.cfg.jumpHipVelTorsoPerSec && aboveStanding >= this.cfg.jumpAboveStandingTorso) {
        this.armed = false;
        this.settledSince = null;
        return [{ type: 'jump', big: armsUp, t: s.t }];
      }
      return [];
    }
    // Re-arm once back down near standing height, or after a still moment (landed elsewhere).
    const landed = aboveStanding < this.cfg.jumpAboveStandingTorso / 2;
    const still = Math.abs(hipUp) < 0.25 * this.cfg.jumpHipVelTorsoPerSec;
    if (still) this.settledSince ??= s.t;
    else this.settledSince = null;
    if (landed || (this.settledSince !== null && s.t - this.settledSince >= SETTLED_REARM_MS)) {
      this.armed = true;
      this.settledSince = null;
    }
    return [];
  }

  /** Let the standing height follow slow drift, but never crouches or jumps. */
  private followBaseline(s: Sample, hipUp: number): void {
    const near = Math.abs(s.hipY - this.baselineY) / this.cal.torsoLen <= BASELINE_BAND_TORSO;
    if (this.armed && near && Math.abs(hipUp) < BASELINE_STILL_TORSO_PER_SEC) {
      this.baselineY += (s.hipY - this.baselineY) * BASELINE_FOLLOW;
    }
  }

  /** A hip bounce = rise then fall of at least bounceTorso; each one counts as a step. */
  private trackBounce(s: Sample): void {
    const p = this.cfg.bounceTorso * this.cal.torsoLen;
    if (this.bounceDir === null) {
      this.bounceDir = 'down';
      this.bounceExtreme = s.hipY;
      return;
    }
    if (this.bounceDir === 'up') {
      if (s.hipY < this.bounceExtreme) this.bounceExtreme = s.hipY;
      else if (s.hipY - this.bounceExtreme >= p) {
        // Came down from a peak: a step if the rise was running-sized.
        const rise = (this.bounceTrough - this.bounceExtreme) / this.cal.torsoLen;
        if (rise <= this.cfg.bounceMaxTorso) this.bounceSteps.push(s.t);
        this.bounceDir = 'down';
        this.bounceExtreme = s.hipY;
      }
    } else if (s.hipY > this.bounceExtreme) {
      this.bounceExtreme = s.hipY;
    } else if (this.bounceExtreme - s.hipY >= p) {
      this.bounceTrough = this.bounceExtreme;
      this.bounceDir = 'up';
      this.bounceExtreme = s.hipY;
    }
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
        if (this.lastLiftSide && this.lastLiftSide !== side) this.kneeSteps.push(f.t);
        this.lastLiftSide = side;
      }
    }
    this.kneeUp = up;
  }

  /** Steps per second over the pace window: the stronger of knee lifts and hip bounces. */
  stepsPerSec(now: number): number {
    const w = this.cfg.paceWindowMs;
    this.kneeSteps = this.kneeSteps.filter((t) => now - t <= w);
    this.bounceSteps = this.bounceSteps.filter((t) => now - t <= w);
    return Math.max(this.kneeSteps.length, this.bounceSteps.length) / (w / 1000);
  }

  runPace(now: number): number {
    return Math.min(1, Math.max(0, this.stepsPerSec(now) / this.cfg.fullPaceStepsPerSec));
  }

  runState(now: number): RunState {
    const sps = this.stepsPerSec(now);
    if (sps >= this.cfg.runStepsPerSec) return 'running';
    if (sps >= this.cfg.jogStepsPerSec) return 'jogging';
    return 'standing';
  }

  reset(): void {
    this.history = [];
    this.armed = true;
    this.settledSince = null;
    this.kneeUp = { L: false, R: false };
    this.lastLiftSide = null;
    this.kneeSteps = [];
    this.bounceSteps = [];
    this.bounceDir = null;
    this.wrists = [];
  }
}
