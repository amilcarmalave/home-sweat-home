/** Pose data as the tracking layer sees it: MediaPipe's 33 landmarks, mirrored. */

export interface Landmark {
  /** Normalized 0..1, mirrored so the player's left is screen left. */
  x: number;
  /** Normalized 0..1, y grows downward. */
  y: number;
  z: number;
  visibility: number;
}

export interface PoseFrame {
  /** ms (performance.now clock) when the pose result was ready. */
  t: number;
  /** ms (performance.now clock) when the camera captured the frame. */
  captureT: number;
  /** 33 landmarks in MediaPipe order. */
  landmarks: Landmark[];
}

export const LM = {
  NOSE: 0,
  L_SHOULDER: 11,
  R_SHOULDER: 12,
  L_WRIST: 15,
  R_WRIST: 16,
  L_HIP: 23,
  R_HIP: 24,
  L_KNEE: 25,
  R_KNEE: 26,
  L_ANKLE: 27,
  R_ANKLE: 28,
} as const;

export const KEY_LANDMARKS: readonly number[] = [
  LM.L_SHOULDER, LM.R_SHOULDER, LM.L_HIP, LM.R_HIP, LM.L_KNEE, LM.R_KNEE, LM.L_ANKLE, LM.R_ANKLE,
];

export interface Point {
  x: number;
  y: number;
}

export function mid(a: Landmark, b: Landmark): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export function hipCenter(f: PoseFrame): Point {
  return mid(f.landmarks[LM.L_HIP], f.landmarks[LM.R_HIP]);
}

export function shoulderCenter(f: PoseFrame): Point {
  return mid(f.landmarks[LM.L_SHOULDER], f.landmarks[LM.R_SHOULDER]);
}

export function ankleCenter(f: PoseFrame): Point {
  return mid(f.landmarks[LM.L_ANKLE], f.landmarks[LM.R_ANKLE]);
}

export function torsoLength(f: PoseFrame): number {
  const s = shoulderCenter(f);
  const h = hipCenter(f);
  return Math.hypot(s.x - h.x, s.y - h.y);
}

export function minVisibility(f: PoseFrame, indices: readonly number[]): number {
  let v = 1;
  for (const i of indices) v = Math.min(v, f.landmarks[i]?.visibility ?? 0);
  return v;
}

/** Minimum visibility over the key body landmarks (shoulders, hips, knees, ankles). */
export function keyVisibility(f: PoseFrame): number {
  return minVisibility(f, KEY_LANDMARKS);
}
