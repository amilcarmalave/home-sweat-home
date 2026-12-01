/**
 * Synthetic MediaPipe-style poses for tests. Coordinates are normalized
 * (0..1, y down) and already mirrored like PoseFrame. Standing reference:
 * torsoLen .25, shoulderWidth .12, legRatio 1.44.
 */
import type { Landmark, PoseFrame } from '../../src/tracking/pose';

type P = [number, number];
interface Skel {
  nose: P; ls: P; rs: P; le: P; re: P; lw: P; rw: P;
  lh: P; rh: P; lk: P; rk: P; la: P; ra: P;
}

function build(s: Skel): Landmark[] {
  const lm = (p: P): Landmark => ({ x: p[0], y: p[1], z: 0, visibility: 1 });
  const out: Landmark[] = new Array(33);
  for (let i = 0; i <= 10; i++) out[i] = lm(s.nose);
  out[11] = lm(s.ls); out[12] = lm(s.rs);
  out[13] = lm(s.le); out[14] = lm(s.re);
  out[15] = lm(s.lw); out[16] = lm(s.rw);
  for (const i of [17, 19, 21]) out[i] = lm(s.lw);
  for (const i of [18, 20, 22]) out[i] = lm(s.rw);
  out[23] = lm(s.lh); out[24] = lm(s.rh);
  out[25] = lm(s.lk); out[26] = lm(s.rk);
  out[27] = lm(s.la); out[28] = lm(s.ra);
  for (const i of [29, 31]) out[i] = lm(s.la);
  for (const i of [30, 32]) out[i] = lm(s.ra);
  return out;
}

export function standing(): Landmark[] {
  return build({
    nose: [0.5, 0.15],
    ls: [0.44, 0.25], rs: [0.56, 0.25],
    le: [0.42, 0.37], re: [0.58, 0.37],
    lw: [0.42, 0.48], rw: [0.58, 0.48],
    lh: [0.46, 0.5], rh: [0.54, 0.5],
    lk: [0.46, 0.68], rk: [0.54, 0.68],
    la: [0.46, 0.86], ra: [0.54, 0.86],
  });
}

export function crouching(): Landmark[] {
  return build({
    nose: [0.5, 0.32],
    ls: [0.44, 0.42], rs: [0.56, 0.42],
    le: [0.42, 0.52], re: [0.58, 0.52],
    lw: [0.43, 0.6], rw: [0.57, 0.6],
    lh: [0.46, 0.65], rh: [0.54, 0.65],
    lk: [0.42, 0.72], rk: [0.58, 0.72],
    la: [0.46, 0.86], ra: [0.54, 0.86],
  });
}

export function prone(): Landmark[] {
  return build({
    nose: [0.25, 0.78],
    ls: [0.35, 0.79], rs: [0.35, 0.81],
    le: [0.32, 0.83], re: [0.32, 0.85],
    lw: [0.3, 0.85], rw: [0.3, 0.86],
    lh: [0.6, 0.81], rh: [0.6, 0.83],
    lk: [0.72, 0.82], rk: [0.72, 0.84],
    la: [0.85, 0.83], ra: [0.85, 0.85],
  });
}

export function squatThrust(): Landmark[] {
  return build({
    nose: [0.5, 0.48],
    ls: [0.44, 0.55], rs: [0.56, 0.55],
    le: [0.45, 0.7], re: [0.55, 0.7],
    lw: [0.45, 0.85], rw: [0.55, 0.85],
    lh: [0.46, 0.7], rh: [0.54, 0.7],
    lk: [0.42, 0.75], rk: [0.58, 0.75],
    la: [0.46, 0.86], ra: [0.54, 0.86],
  });
}

const clone = (b: Landmark[]) => b.map((l) => ({ ...l }));

/** Both wrists high above the head (y .05 for a standing base). */
export function armsUp(base: Landmark[]): Landmark[] {
  const out = clone(base);
  const wristY = Math.min(0.05, out[0].y - 0.1);
  for (const i of [15, 17, 19, 21, 16, 18, 20, 22]) out[i].y = wristY;
  out[13].y = out[14].y = wristY + 0.07;
  return out;
}

/** Raise one knee (to y .55) as in running in place. */
export function kneeLift(base: Landmark[], side: 'L' | 'R'): Landmark[] {
  const out = clone(base);
  const knee = side === 'L' ? 25 : 26;
  const feet = side === 'L' ? [27, 29, 31] : [28, 30, 32];
  out[knee].y = 0.55;
  for (const i of feet) out[i].y = 0.7;
  return out;
}

export function shift(base: Landmark[], dx: number, dy: number, indices?: number[]): Landmark[] {
  const out = clone(base);
  const set = indices ? new Set(indices) : null;
  out.forEach((l, i) => {
    if (!set || set.has(i)) { l.x += dx; l.y += dy; }
  });
  return out;
}

export function scaleAbout(base: Landmark[], s: number, cx = 0.5, cy = 0.5): Landmark[] {
  return clone(base).map((l) => ({ ...l, x: cx + (l.x - cx) * s, y: cy + (l.y - cy) * s }));
}

export function hidden(base: Landmark[], indices?: number[]): Landmark[] {
  const out = clone(base);
  const set = indices ? new Set(indices) : null;
  out.forEach((l, i) => {
    if (!set || set.has(i)) l.visibility = 0;
  });
  return out;
}

export const ANKLES_AND_FEET = [27, 28, 29, 30, 31, 32];
export const HIPS_AND_ANKLES = [23, 24, 27, 28, 29, 30, 31, 32];

/** Frames at a fixed rate: captureT = t0 + i*1000/fps, t = captureT + 30. */
export function seq(poses: Landmark[][], fps: number, t0 = 0): PoseFrame[] {
  return poses.map((landmarks, i) => {
    const captureT = t0 + (i * 1000) / fps;
    return { captureT, t: captureT + 30, landmarks };
  });
}

export function repeat(pose: Landmark[], n: number): Landmark[][] {
  return Array.from({ length: n }, () => pose);
}

/** Lying stomach-down head-first toward a low camera: foreshortened, shoulders near the floor. */
export function proneForward(): Landmark[] {
  return build({
    nose: [0.5, 0.78],
    ls: [0.43, 0.8], rs: [0.57, 0.8],
    le: [0.4, 0.83], re: [0.6, 0.83],
    lw: [0.38, 0.84], rw: [0.62, 0.84],
    lh: [0.45, 0.76], rh: [0.55, 0.76],
    lk: [0.46, 0.74], rk: [0.54, 0.74],
    la: [0.47, 0.73], ra: [0.53, 0.73],
  });
}

/** T-pose / glide: both arms straight out to the sides at shoulder height. */
export function armsOut(base: Landmark[]): Landmark[] {
  const out = clone(base);
  const sy = (out[11].y + out[12].y) / 2;
  const sw = Math.abs(out[11].x - out[12].x);
  const set = (i: number, x: number, y: number) => { out[i].x = x; out[i].y = y; };
  set(13, out[11].x - 0.6 * sw, sy); set(14, out[12].x + 0.6 * sw, sy);
  for (const i of [15, 17, 19, 21]) set(i, out[11].x - 1.3 * sw, sy + 0.01);
  for (const i of [16, 18, 20, 22]) set(i, out[12].x + 1.3 * sw, sy + 0.01);
  return out;
}

/** Shield: forearms up in front of the face, wrists near the face, elbows below. */
export function shield(base: Landmark[]): Landmark[] {
  const out = clone(base);
  const cx = (out[11].x + out[12].x) / 2;
  const nose = out[0].y;
  const sy = (out[11].y + out[12].y) / 2;
  for (const i of [15, 17, 19, 21]) { out[i].x = cx - 0.03; out[i].y = nose + 0.02; }
  for (const i of [16, 18, 20, 22]) { out[i].x = cx + 0.03; out[i].y = nose + 0.02; }
  out[13].x = cx - 0.05; out[13].y = sy + 0.05;
  out[14].x = cx + 0.05; out[14].y = sy + 0.05;
  return out;
}

/** One arm mid-punch: wrist at chest height, `depth` toward the camera (negative z). */
export function punchPose(base: Landmark[], side: 'L' | 'R', depth: number): Landmark[] {
  const out = clone(base);
  const wrists = side === 'L' ? [15, 17, 19, 21] : [16, 18, 20, 22];
  const cx = (out[11].x + out[12].x) / 2;
  const chest = (out[11].y + out[23].y) / 2;
  for (const i of wrists) { out[i].x = cx + (side === 'L' ? -0.02 : 0.02); out[i].y = chest; out[i].z = -depth; }
  return out;
}
