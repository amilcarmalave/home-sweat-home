import { computeCalibration, type Calibration } from '../../src/tracking/calibration';
import type { Landmark } from '../../src/tracking/pose';
import { repeat, seq, standing } from './poseBuilder';

/** Calibration from 40 frames of a still pose (standing by default). */
export function calibrateOn(pose: Landmark[] = standing()): Calibration {
  const r = computeCalibration(seq(repeat(pose, 40), 30));
  if (!r.ok) throw new Error(`calibration failed: ${r.reason}`);
  return r.calibration;
}
