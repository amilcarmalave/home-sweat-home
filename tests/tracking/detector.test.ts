import { describe, expect, test } from 'vitest';
import { PoseActionDetector } from '../../src/tracking/detector';
import type { PoseFrame } from '../../src/tracking/pose';
import { crouching, hidden, prone, repeat, seq, shift, standing } from '../helpers/poseBuilder';
import { calibrateOn } from '../helpers/calibrate';

const cal = calibrateOn();

/** Feed frames, polling after each one; returns the polled states. */
function run(det: PoseActionDetector, frames: PoseFrame[]) {
  return frames.map((f) => {
    det.update(f);
    return { t: f.t, state: det.poll(f.t) };
  });
}

describe('PoseActionDetector posture', () => {
  test('dive emits one event on entry', () => {
    const det = new PoseActionDetector(cal);
    for (const f of seq([...repeat(standing(), 5), ...repeat(prone(), 5)], 30)) det.update(f);
    const s = det.poll(400);
    expect(s.dive).toBe(true);
    expect(s.events.filter((e) => e.type === 'dive')).toHaveLength(1);
    expect(det.poll(420).events).toHaveLength(0);
  });

  test('tracked survives short visibility flicker', () => {
    const poses = Array.from({ length: 30 }, (_, i) => (Math.floor(i / 3) % 2 ? hidden(standing()) : standing()));
    const states = run(new PoseActionDetector(cal), seq(poses, 30));
    expect(states.every((s) => s.state.tracked)).toBe(true);
  });

  test('tracked false after grace', () => {
    const frames = seq([...repeat(standing(), 5), ...repeat(hidden(standing()), 19)], 30);
    const states = run(new PoseActionDetector(cal), frames);
    expect(states.at(-1)!.state.tracked).toBe(false);
  });

  test('lost while low holds dive, then times out', () => {
    const det = new PoseActionDetector(cal);
    const frames = seq([...repeat(crouching(), 3), ...repeat(hidden(crouching()), 60)], 30);
    for (const f of frames) det.update(f);
    const lastVisibleT = frames[2].t;
    const during = det.poll(lastVisibleT + 1000);
    expect(during.tracked).toBe(true);
    expect(during.dive).toBe(true);
    const after = det.poll(lastVisibleT + 1600);
    expect(after.tracked).toBe(false);
    expect(after.dive).toBe(false);
  });

  test('visible crouch polled between frames stays a crouch', () => {
    const det = new PoseActionDetector(cal);
    const frames = seq(repeat(crouching(), 3), 30);
    for (const f of frames) det.update(f);
    const s = det.poll(frames[2].t + 20);
    expect(s.crouch).toBe(true);
    expect(s.dive).toBe(false);
  });

  test('single-frame teleport ignored', () => {
    const poses = [...repeat(standing(), 5), shift(standing(), 0.6, 0), ...repeat(standing(), 5)];
    const states = run(new PoseActionDetector(cal), seq(poses, 30));
    expect(Math.max(...states.map((s) => s.state.laneX))).toBeLessThanOrEqual(0.1);
  });

  test('persistent move accepted', () => {
    const poses = [...repeat(standing(), 5), ...repeat(shift(standing(), 0.6, 0), 3)];
    const states = run(new PoseActionDetector(cal), seq(poses, 30));
    expect(states.at(-1)!.state.laneX).toBe(1);
  });

  test('confirmed teleport does not fire a jump', () => {
    const poses = [...repeat(standing(), 10), ...repeat(shift(standing(), 0.6, -0.05), 10)];
    const states = run(new PoseActionDetector(cal), seq(poses, 30));
    expect(states.flatMap((s) => s.state.events).filter((e) => e.type === 'jump')).toHaveLength(0);
  });

  test('exposes captureT of the last frame', () => {
    const det = new PoseActionDetector(cal);
    det.update({ t: 130, captureT: 100, landmarks: standing() });
    expect(det.lastCaptureT).toBe(100);
  });
});

describe('PoseActionDetector frame starvation', () => {
  test('no new frames for longer than the grace period → not tracked', () => {
    const det = new PoseActionDetector(cal);
    det.update({ t: 1000, captureT: 970, landmarks: crouching() });
    expect(det.poll(1010).crouch).toBe(true);
    const later = det.poll(2000);
    expect(later.tracked).toBe(false);
    expect(later.crouch).toBe(false);
  });
});

describe('PoseActionDetector crouch hysteresis', () => {
  const lerp = (k: number) =>
    crouching().map((l, i) => ({ ...l, x: l.x + (standing()[i].x - l.x) * k, y: l.y + (standing()[i].y - l.y) * k }));

  test('wobbling near the crouch threshold stays one crouch', () => {
    const poses = [...repeat(standing(), 5), ...Array.from({ length: 12 }, (_, i) => lerp(i % 2 ? 0.75 : 0.6))];
    let entries = 0;
    let prev = false;
    for (const s of run(new PoseActionDetector(cal), seq(poses, 30))) {
      if (s.state.crouch && !prev) entries++;
      prev = s.state.crouch;
    }
    expect(entries).toBe(1);
  });

  test('standing back up ends the crouch', () => {
    const states = run(new PoseActionDetector(cal), seq([...repeat(crouching(), 5), ...repeat(standing(), 3)], 30));
    expect(states.at(-1)!.state.crouch).toBe(false);
  });
});
