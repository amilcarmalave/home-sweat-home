import { describe, expect, test } from 'vitest';
import { DEFAULT_CONFIG } from '../../src/tracking/config';
import { PoseActionDetector } from '../../src/tracking/detector';
import { MotionTracker } from '../../src/tracking/motion';
import type { ActionEvent } from '../../src/input/types';
import type { Landmark, PoseFrame } from '../../src/tracking/pose';
import { calibrateOn } from '../helpers/calibrate';
import { armsUp, crouching, kneeLift, repeat, seq, shift, standing } from '../helpers/poseBuilder';

const cal = calibrateOn();

/** Whole body rises 0.08 over 150 ms, hangs 100 ms, lands over 150 ms; standing before/after. */
function jumpFrames(base: Landmark[], fps: number, t0 = 0, leadMs = 300, tailMs = 300) {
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

function feed(m: MotionTracker, frames: PoseFrame[], arms = false): ActionEvent[] {
  return frames.flatMap((f) => m.update(f, arms));
}

function lerpPose(a: Landmark[], b: Landmark[], k: number): Landmark[] {
  return a.map((l, i) => ({ ...l, x: l.x + (b[i].x - l.x) * k, y: l.y + (b[i].y - l.y) * k }));
}

/** Knee lifts every `periodMs`, each held 150 ms, alternating sides unless `sameSide`. */
function runFrames(durationMs: number, periodMs: number, sameSide = false, fps = 30) {
  const frames: PoseFrame[] = [];
  for (let ms = 0; ms < durationMs; ms += 1000 / fps) {
    const n = Math.floor(ms / periodMs);
    const lifted = ms - n * periodMs < 150;
    const side = sameSide || n % 2 === 0 ? 'L' : 'R';
    frames.push({ captureT: ms, t: ms + 30, landmarks: lifted ? kneeLift(standing(), side) : standing() });
  }
  return frames;
}

describe('MotionTracker jumps', () => {
  test('jump at 30 fps fires exactly once, on the way up', () => {
    const { frames, apexT } = jumpFrames(standing(), 30);
    const ev = feed(new MotionTracker(cal, DEFAULT_CONFIG), frames);
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ type: 'jump', big: false });
    expect(ev[0].t).toBeLessThan(apexT);
  });

  test('jump at 15 fps fires exactly once', () => {
    const ev = feed(new MotionTracker(cal, DEFAULT_CONFIG), jumpFrames(standing(), 15).frames);
    expect(ev).toHaveLength(1);
  });

  test('arms-up jump is big', () => {
    const ev = feed(new MotionTracker(cal, DEFAULT_CONFIG), jumpFrames(armsUp(standing()), 30).frames, true);
    expect(ev).toEqual([expect.objectContaining({ type: 'jump', big: true })]);
  });

  test('rising from a crouch is not a jump', () => {
    const poses = [
      ...repeat(crouching(), 10),
      ...Array.from({ length: 7 }, (_, i) => lerpPose(crouching(), standing(), (i + 1) / 7)),
      ...repeat(standing(), 10),
    ];
    expect(feed(new MotionTracker(cal, DEFAULT_CONFIG), seq(poses, 30))).toHaveLength(0);
  });

  test('two jumps in a row both fire', () => {
    const a = jumpFrames(standing(), 30, 0, 300, 300);
    const b = jumpFrames(standing(), 30, a.endT, 0, 300);
    expect(feed(new MotionTracker(cal, DEFAULT_CONFIG), [...a.frames, ...b.frames])).toHaveLength(2);
  });

  test('landing in a different spot still re-arms the next jump', () => {
    const a = jumpFrames(standing(), 30, 0, 300, 0);
    const landed = shift(standing(), 0, 0.04); // landed a step closer: feet lower in the image
    const settle = seq(repeat(landed, 20), 30, a.endT + 33);
    const b = jumpFrames(landed, 30, settle.at(-1)!.captureT + 33, 0, 300);
    expect(feed(new MotionTracker(cal, DEFAULT_CONFIG), [...a.frames, ...settle, ...b.frames])).toHaveLength(2);
  });

  test('frame gap does not create a jump', () => {
    const m = new MotionTracker(cal, DEFAULT_CONFIG);
    feed(m, seq(repeat(standing(), 10), 30));
    const after = [
      { captureT: 2300, t: 2330, landmarks: shift(standing(), 0, -0.05) },
      { captureT: 2333, t: 2363, landmarks: shift(standing(), 0, -0.05) },
    ];
    expect(feed(m, after)).toHaveLength(0);
  });
});

describe('MotionTracker run pace', () => {
  test('alternating knee lifts at 3 steps/s → runPace near 1', () => {
    const m = new MotionTracker(cal, DEFAULT_CONFIG);
    const frames = runFrames(2000, 333);
    feed(m, frames);
    const pace = m.runPace(frames.at(-1)!.t);
    expect(pace).toBeGreaterThanOrEqual(0.8);
    expect(pace).toBeLessThanOrEqual(1);
  });

  test('same knee repeatedly does not count', () => {
    const m = new MotionTracker(cal, DEFAULT_CONFIG);
    const frames = runFrames(2000, 333, true);
    feed(m, frames);
    expect(m.runPace(frames.at(-1)!.t)).toBe(0);
  });

  test('pace decays to 0 after stopping', () => {
    const m = new MotionTracker(cal, DEFAULT_CONFIG);
    const frames = runFrames(2000, 333);
    feed(m, frames);
    expect(m.runPace(frames.at(-1)!.t + 2100)).toBe(0);
  });

  test('knee lifts are not jumps', () => {
    expect(feed(new MotionTracker(cal, DEFAULT_CONFIG), runFrames(2000, 333))).toHaveLength(0);
  });
});

describe('PoseActionDetector motion wiring', () => {
  test('detector reports jump events and run pace', () => {
    const det = new PoseActionDetector(cal);
    const { frames } = jumpFrames(standing(), 30);
    for (const f of frames) det.update(f);
    expect(det.poll(frames.at(-1)!.t).events.filter((e) => e.type === 'jump')).toHaveLength(1);

    const run = runFrames(2000, 333).map((f) => ({ ...f, t: f.t + 5000, captureT: f.captureT + 5000 }));
    for (const f of run) det.update(f);
    expect(det.poll(run.at(-1)!.t).runPace).toBeGreaterThanOrEqual(0.8);
  });
});
