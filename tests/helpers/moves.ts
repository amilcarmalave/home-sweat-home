import type { Landmark, PoseFrame } from '../../src/tracking/pose';
import { shift } from './poseBuilder';

/** Whole body rises 0.08 over 150 ms, hangs 100 ms, lands over 150 ms; standing before/after. */
export function jumpFrames(base: Landmark[], fps: number, t0 = 0, leadMs = 300, tailMs = 300) {
  const total = leadMs + 400 + tailMs;
  const frames: PoseFrame[] = [];
  for (let ms = 0; ms <= total; ms += 1000 / fps) {
    const j = ms - leadMs;
    const h = j < 0 ? 0 : j < 150 ? (0.08 * j) / 150 : j < 250 ? 0.08 : j < 400 ? 0.08 * (1 - (j - 250) / 150) : 0;
    const captureT = t0 + ms;
    frames.push({ captureT, t: captureT + 30, landmarks: shift(base, 0, -h) });
  }
  return { frames, apexT: t0 + leadMs + 150 + 30, endT: t0 + total + 30 };
}

/** A small hop: whole body rises `height` over 150 ms, back down over 150 ms. */
export function hopFrames(base: Landmark[], fps: number, height = 0.04, t0 = 0) {
  const frames: PoseFrame[] = [];
  for (let ms = 0; ms <= 900; ms += 1000 / fps) {
    const j = ms - 300;
    const h = j < 0 ? 0 : j < 150 ? (height * j) / 150 : j < 300 ? height * (1 - (j - 150) / 150) : 0;
    frames.push({ captureT: t0 + ms, t: t0 + ms + 30, landmarks: shift(base, 0, -h) });
  }
  return frames;
}

/**
 * Jogging in place: alternating feet lift 0.1 (knee 0.08), and the whole body
 * bounces up 0.025 on each step — realistic enough to trip a naive jump rule.
 */
export function jogFrames(base: Landmark[], fps: number, durationMs = 3000, stepMs = 333) {
  const frames: PoseFrame[] = [];
  for (let ms = 0; ms < durationMs; ms += 1000 / fps) {
    const n = Math.floor(ms / stepMs);
    const phase = (ms - n * stepMs) / stepMs; // 0..1 within a step
    const lift = Math.sin(Math.PI * phase);
    const bounce = 0.025 * Math.sin(Math.PI * phase);
    const side = n % 2 === 0 ? 'L' : 'R';
    const foot = side === 'L' ? [27, 29, 31] : [28, 30, 32];
    const knee = side === 'L' ? 25 : 26;
    let pose = shift(base, 0, -bounce);
    pose = shift(pose, 0, -0.1 * lift, foot);
    pose = shift(pose, 0, -0.08 * lift, [knee]);
    frames.push({ captureT: ms, t: ms + 30, landmarks: pose });
  }
  return frames;
}
