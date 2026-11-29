import { LM, hipCenter, keyVisibility, mid, torsoLength, type PoseFrame } from './pose';

/** The player's standing reference. All detection thresholds are relative to it. */
export interface Calibration {
  centerX: number;
  hipY: number;
  kneeY: number;
  ankleY: number;
  torsoLen: number;
  shoulderWidth: number;
  /** (ankleY - hipY) / torsoLen — distance-invariant leg/torso proportion. */
  legRatio: number;
}

export type CalibrationResult =
  | { ok: true; calibration: Calibration }
  | { ok: false; reason: 'not-enough-frames' | 'body-not-visible' | 'moving' };

const MIN_FRAMES = 30;
const MIN_VISIBILITY = 0.5;
const MIN_VISIBLE_SHARE = 0.9;
const MAX_SWAY_TORSO = 0.05;

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function stdDev(xs: number[]): number {
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
}

export function computeCalibration(frames: PoseFrame[]): CalibrationResult {
  if (frames.length < MIN_FRAMES) return { ok: false, reason: 'not-enough-frames' };

  const visible = frames.filter((f) => keyVisibility(f) >= MIN_VISIBILITY);
  if (visible.length < MIN_VISIBLE_SHARE * frames.length) return { ok: false, reason: 'body-not-visible' };

  const hips = visible.map(hipCenter);
  const torsoLen = median(visible.map(torsoLength));
  const sway = Math.max(stdDev(hips.map((h) => h.x)), stdDev(hips.map((h) => h.y)));
  if (sway > MAX_SWAY_TORSO * torsoLen) return { ok: false, reason: 'moving' };

  const hipY = median(hips.map((h) => h.y));
  const ankleY = median(visible.map((f) => mid(f.landmarks[LM.L_ANKLE], f.landmarks[LM.R_ANKLE]).y));
  const kneeY = median(visible.map((f) => mid(f.landmarks[LM.L_KNEE], f.landmarks[LM.R_KNEE]).y));
  const shoulderWidth = median(
    visible.map((f) => Math.abs(f.landmarks[LM.L_SHOULDER].x - f.landmarks[LM.R_SHOULDER].x)),
  );

  return {
    ok: true,
    calibration: {
      centerX: median(hips.map((h) => h.x)),
      hipY,
      kneeY,
      ankleY,
      torsoLen,
      shoulderWidth,
      legRatio: (ankleY - hipY) / torsoLen,
    },
  };
}
