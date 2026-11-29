import { computeCalibration, type Calibration } from './calibration';
import { framingHint, type FramingHint } from './framing';
import type { PoseFrame } from './pose';

export type AutoCalStatus = 'framing' | 'hold-still' | 'done';

export interface AutoCalState {
  status: AutoCalStatus;
  hint: FramingHint | null;
  /** 0..1 — how much of the still window has been collected. */
  progress: number;
  calibration?: Calibration;
}

/**
 * Calibrates by itself: once the whole body is in frame and still for
 * `stillMs`, it runs calibration on that window. Any framing problem or
 * movement clears the window.
 */
export class AutoCalibrator {
  private readonly stillMs: number;
  private window: PoseFrame[] = [];
  private done: AutoCalState | null = null;

  constructor(opts: { stillMs?: number } = {}) {
    this.stillMs = opts.stillMs ?? 2000;
  }

  push(f: PoseFrame | null): AutoCalState {
    if (this.done) return this.done;

    const hint = framingHint(f);
    if (hint || !f) {
      this.window = [];
      return { status: 'framing', hint: hint ?? 'no-body', progress: 0 };
    }

    this.window.push(f);
    const span = f.t - this.window[0].t;
    if (span < this.stillMs) {
      // Bail out early if they're clearly moving, so progress reflects real stillness.
      if (this.window.length >= 30) {
        const r = computeCalibration(this.window);
        if (!r.ok && r.reason === 'moving') this.window = [f];
      }
      const progress = Math.min(1, (f.t - this.window[0].t) / this.stillMs);
      return { status: 'hold-still', hint: null, progress };
    }

    const r = computeCalibration(this.window);
    if (r.ok) {
      this.done = { status: 'done', hint: null, progress: 1, calibration: r.calibration };
      return this.done;
    }
    this.window = [f];
    return { status: 'hold-still', hint: null, progress: 0 };
  }

  reset(): void {
    this.window = [];
    this.done = null;
  }
}
