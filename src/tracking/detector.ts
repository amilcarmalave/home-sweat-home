import type { ActionEvent, Controller, ControllerState } from '../input/types';
import type { Calibration } from './calibration';
import { DEFAULT_CONFIG, type DetectorConfig } from './config';
import type { PoseFrame } from './pose';
import { MotionTracker } from './motion';
import { readPosture, type PostureReading } from './posture';

/**
 * Turns a stream of pose frames into the controller contract: smoothing,
 * lost-tracking grace, out-of-frame dive hold, and teleport rejection.
 */
export class PoseActionDetector implements Controller {
  readonly id: string;
  private readonly cal: Calibration;
  private readonly cfg: DetectorConfig;
  private readonly motion: MotionTracker;

  private reading: PostureReading | null = null;
  private lastVisibleT = -Infinity;
  private lastWasLow = false;
  private crouchLatched = false;
  private latestVisible = false;
  private teleportCount = 0;
  private reportedDive = false;
  private events: ActionEvent[] = [];
  private _lastCaptureT = 0;

  constructor(cal: Calibration, cfg: Partial<DetectorConfig> = {}, id = 'camera') {
    this.cal = cal;
    this.cfg = { ...DEFAULT_CONFIG, ...cfg };
    this.id = id;
    this.motion = new MotionTracker(cal, this.cfg);
  }

  get lastCaptureT(): number {
    return this._lastCaptureT;
  }

  update(f: PoseFrame): void {
    this._lastCaptureT = f.captureT;
    let r = readPosture(f, this.cal, this.cfg);
    this.latestVisible = r.visible;
    if (!r.visible) return;

    if (this.reading && Math.abs(r.hipX - this.reading.hipX) > this.cfg.teleportFrameWidth) {
      this.teleportCount++;
      if (this.teleportCount < this.cfg.teleportConfirmFrames) return;
      // Accepted a new position: old motion history would read as a huge velocity.
      this.motion.reset();
    }
    this.teleportCount = 0;
    // Hysteresis: enter below crouchKneeGapRatio, leave only above crouchExitKneeGapRatio.
    this.crouchLatched = !r.dive && r.kneeGapRatio < (this.crouchLatched ? this.cfg.crouchExitKneeGapRatio : this.cfg.crouchKneeGapRatio);
    this.reading = { ...r, crouch: this.crouchLatched };
    r = this.reading;
    this.lastVisibleT = f.t;
    this.lastWasLow = r.crouch || r.dive;
    this.events.push(...this.motion.update(f, r.armsUp));
  }

  poll(now: number): ControllerState {
    const sinceVisible = now - this.lastVisibleT;
    const r = this.reading;
    let state: Omit<ControllerState, 'events'>;

    // A visible last frame only counts while frames keep coming (the source may have stalled).
    if (r && this.latestVisible && sinceVisible <= this.cfg.lostGraceMs) {
      state = { ...this.fromReading(r), runPace: this.motion.runPace(now), runState: this.motion.runState(now) };
    } else if (r && !this.latestVisible && this.lastWasLow && sinceVisible <= this.cfg.lowLossHoldMs) {
      // Dropped below the frame from a crouch/dive: treat as a dive.
      state = { ...this.fromReading(r), crouch: false, dive: true };
    } else if (r && sinceVisible <= this.cfg.lostGraceMs) {
      state = this.fromReading(r);
    } else {
      state = {
        laneX: r?.laneX ?? 0, crouch: false, dive: false, armsUp: false, armsOut: false, shield: false,
        runPace: 0, runState: 'standing', tracked: false, confidence: 0,
      };
    }

    if (state.dive && !this.reportedDive) this.events.push({ type: 'dive', t: now });
    this.reportedDive = state.dive;

    const events = this.events;
    this.events = [];
    return { ...state, events };
  }

  private fromReading(r: PostureReading): Omit<ControllerState, 'events'> {
    return {
      laneX: r.laneX, crouch: r.crouch, dive: r.dive, armsUp: r.armsUp, armsOut: r.armsOut, shield: r.shield,
      runPace: 0, runState: 'standing', tracked: true, confidence: r.confidence,
    };
  }

  dispose(): void {
    this.events = [];
  }
}
