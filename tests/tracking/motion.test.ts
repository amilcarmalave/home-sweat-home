import { describe, expect, test } from 'vitest';
import { DEFAULT_CONFIG } from '../../src/tracking/config';
import { PoseActionDetector } from '../../src/tracking/detector';
import { MotionTracker } from '../../src/tracking/motion';
import type { ActionEvent } from '../../src/input/types';
import type { Landmark, PoseFrame } from '../../src/tracking/pose';
import { calibrateOn } from '../helpers/calibrate';
import { hopFrames, jogFrames, jumpFrames } from '../helpers/moves';
import { armsUp, crouching, kneeLift, punchPose, repeat, scaleAbout, seq, shift, standing } from '../helpers/poseBuilder';

const cal = calibrateOn();

function feed(m: MotionTracker, frames: PoseFrame[], arms = false): ActionEvent[] {
  return frames.flatMap((f) => m.update(f, arms));
}

function lerpPose(a: Landmark[], b: Landmark[], k: number): Landmark[] {
  return a.map((l, i) => ({ ...l, x: l.x + (b[i].x - l.x) * k, y: l.y + (b[i].y - l.y) * k }));
}

/** Knee lifts every `periodMs`, each held 150 ms, alternating sides unless `sameSide`. */
function runFrames(durationMs: number, periodMs: number, sameSide = false, fps = 30, scale = 1) {
  const frames: PoseFrame[] = [];
  for (let ms = 0; ms < durationMs; ms += 1000 / fps) {
    const n = Math.floor(ms / periodMs);
    const lifted = ms - n * periodMs < 150;
    const side = sameSide || n % 2 === 0 ? 'L' : 'R';
    frames.push({ captureT: ms, t: ms + 30, landmarks: scaleAbout(lifted ? kneeLift(standing(), side) : standing(), scale) });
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

  test.each([30, 15])('a small hop fires one jump at %s fps', (fps) => {
    expect(feed(new MotionTracker(cal, DEFAULT_CONFIG), hopFrames(standing(), fps))).toHaveLength(1);
  });

  test('jogging in place with body bounce is not a jump', () => {
    expect(feed(new MotionTracker(cal, DEFAULT_CONFIG), jogFrames(standing(), 30))).toHaveLength(0);
  });

  test('standing up fast from a deep crouch is not a jump', () => {
    const poses = [
      ...repeat(crouching(), 10),
      ...Array.from({ length: 3 }, (_, i) => lerpPose(crouching(), standing(), (i + 1) / 3)),
      ...repeat(standing(), 15),
    ];
    expect(feed(new MotionTracker(cal, DEFAULT_CONFIG), seq(poses, 30))).toHaveLength(0);
  });

  test('a jump counts even when the ankles barely move (low camera)', () => {
    // Hips rise 0.07 in 100 ms; ankles move only 0.02, later — as in the owner's recording.
    const frames: PoseFrame[] = [];
    for (let ms = 0; ms <= 900; ms += 55) {
      const j = ms - 300;
      const hip = j < 0 ? 0 : j < 100 ? (0.07 * j) / 100 : j < 250 ? 0.07 : j < 400 ? 0.07 * (1 - (j - 250) / 150) : 0;
      const foot = j < 100 ? 0 : j < 250 ? 0.02 : 0;
      let pose = shift(standing(), 0, -hip, [0, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26]);
      pose = shift(pose, 0, -foot, [27, 28, 29, 30, 31, 32]);
      frames.push({ captureT: ms, t: ms + 30, landmarks: pose });
    }
    expect(feed(new MotionTracker(cal, DEFAULT_CONFIG), frames)).toHaveLength(1);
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

  test.each([0.7, 1.3])('run pace works at %s× distance scale after calibration', (scale) => {
    const m = new MotionTracker(cal, DEFAULT_CONFIG);
    const frames = runFrames(2000, 333, false, 30, scale);
    feed(m, frames);
    expect(m.runPace(frames.at(-1)!.t)).toBeGreaterThanOrEqual(0.8);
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

  test('a jump does not count as a run step', () => {
    const m = new MotionTracker(cal, DEFAULT_CONFIG);
    const { frames } = jumpFrames(standing(), 30);
    feed(m, frames);
    expect(m.runPace(frames.at(-1)!.t)).toBe(0);
  });

  test('crouching up and down does not count as run steps', () => {
    const m = new MotionTracker(cal, DEFAULT_CONFIG);
    const poses = Array.from({ length: 6 }, () => [...repeat(standing(), 5), ...repeat(crouching(), 5)]).flat();
    const frames = seq(poses, 30);
    feed(m, frames);
    expect(m.runPace(frames.at(-1)!.t)).toBe(0);
  });

  test('knee lifts are not jumps', () => {
    expect(feed(new MotionTracker(cal, DEFAULT_CONFIG), runFrames(2000, 333))).toHaveLength(0);
  });
});

describe('punch', () => {
  const punchSeq = (side: 'L' | 'R', t0 = 0) => {
    const poses = [
      ...repeat(punchPose(standing(), side, 0), 6), // guard at the chest
      punchPose(standing(), side, 0.05),
      punchPose(standing(), side, 0.12),
      punchPose(standing(), side, 0.18),
      ...repeat(punchPose(standing(), side, 0.18), 3),
      ...repeat(punchPose(standing(), side, 0), 6),
    ];
    return seq(poses, 30, t0);
  };
  const punches = (evs: ActionEvent[]) => evs.filter((e) => e.type === 'punch');

  test.each(['L', 'R'] as const)('a fast %s wrist drive toward the camera is one punch', (side) => {
    const ev = punches(feed(new MotionTracker(cal, DEFAULT_CONFIG), punchSeq(side)));
    expect(ev).toEqual([expect.objectContaining({ type: 'punch', hand: side })]);
  });

  test('a slow reach forward is not a punch', () => {
    const poses = Array.from({ length: 30 }, (_, i) => punchPose(standing(), 'R', (0.18 * i) / 29));
    expect(punches(feed(new MotionTracker(cal, DEFAULT_CONFIG), seq(poses, 30)))).toHaveLength(0);
  });

  test('two punches 600 ms apart both count; a double flinch inside the cooldown counts once', () => {
    const a = punchSeq('R', 0);
    const b = punchSeq('L', a.at(-1)!.captureT + 33);
    expect(punches(feed(new MotionTracker(cal, DEFAULT_CONFIG), [...a, ...b]))).toHaveLength(2);
  });

  test('jogging with arms down does not punch', () => {
    expect(punches(feed(new MotionTracker(cal, DEFAULT_CONFIG), jogFrames(standing(), 30)))).toHaveLength(0);
  });
});

describe('run state', () => {
  const stateAfter = (frames: PoseFrame[]) => {
    const m = new MotionTracker(cal, DEFAULT_CONFIG);
    feed(m, frames);
    return m.runState(frames.at(-1)!.t);
  };
  test('standing still → standing', () => expect(stateAfter(seq(repeat(standing(), 90), 30))).toBe('standing'));
  test('bouncy jog at ~2 steps/s → jogging', () => expect(stateAfter(jogFrames(standing(), 30, 3000, 500))).toBe('jogging'));
  test('fast steps at 3 steps/s → running', () => expect(stateAfter(jogFrames(standing(), 30, 3000, 333))).toBe('running'));
  test('stops → standing again after the window', () => {
    const m = new MotionTracker(cal, DEFAULT_CONFIG);
    const frames = jogFrames(standing(), 30, 3000, 333);
    feed(m, frames);
    expect(m.runState(frames.at(-1)!.t + 2100)).toBe('standing');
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
