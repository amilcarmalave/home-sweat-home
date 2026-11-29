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
