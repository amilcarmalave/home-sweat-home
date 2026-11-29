import { describe, expect, test } from 'vitest';
import { AutoCalibrator, type AutoCalState } from '../../src/tracking/autoCalibrate';
import { ANKLES_AND_FEET, hidden, repeat, seq, shift, standing } from '../helpers/poseBuilder';
import type { PoseFrame } from '../../src/tracking/pose';

const pushAll = (ac: AutoCalibrator, frames: PoseFrame[]): AutoCalState[] => frames.map((f) => ac.push(f));

describe('AutoCalibrator', () => {
  test('2 s of still standing → done with calibration', () => {
    const states = pushAll(new AutoCalibrator(), seq(repeat(standing(), 61), 30));
    const last = states.at(-1)!;
    expect(last.status).toBe('done');
    expect(last.calibration?.hipY).toBeCloseTo(0.5, 2);
  });

  test('progress rises while holding still', () => {
    const states = pushAll(new AutoCalibrator(), seq(repeat(standing(), 30), 30));
    const last = states.at(-1)!;
    expect(last.status).toBe('hold-still');
    expect(last.progress).toBeGreaterThan(0.43);
    expect(last.progress).toBeLessThan(0.53);
  });

  test('feet cut off keeps it in framing and clears progress', () => {
    const ac = new AutoCalibrator();
    pushAll(ac, seq(repeat(standing(), 30), 30));
    const s = ac.push({ t: 1100, captureT: 1070, landmarks: hidden(standing(), ANKLES_AND_FEET) });
    expect(s.status).toBe('framing');
    expect(s.hint).toBe('feet-cut-off');
    expect(s.progress).toBe(0);
    const after = pushAll(ac, seq(repeat(standing(), 30), 30, 1200)).at(-1)!;
    expect(after.status).toBe('hold-still');
  });

  test('walking in place does not calibrate', () => {
    const poses = Array.from({ length: 90 }, (_, i) => shift(standing(), i % 2 ? 0.03 : -0.03, 0));
    const states = pushAll(new AutoCalibrator(), seq(poses, 30));
    expect(states.some((s) => s.status === 'done')).toBe(false);
  });

  test('null frames count as no body', () => {
    expect(new AutoCalibrator().push(null)).toMatchObject({ status: 'framing', hint: 'no-body', progress: 0 });
  });

  test('done is sticky until reset', () => {
    const ac = new AutoCalibrator();
    pushAll(ac, seq(repeat(standing(), 61), 30));
    expect(ac.push(null).status).toBe('done');
    ac.reset();
    expect(ac.push(null).status).toBe('framing');
  });
});
