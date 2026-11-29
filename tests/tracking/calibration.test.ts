import { describe, expect, test } from 'vitest';
import { computeCalibration } from '../../src/tracking/calibration';
import { ANKLES_AND_FEET, hidden, repeat, scaleAbout, seq, shift, standing } from '../helpers/poseBuilder';

describe('computeCalibration', () => {
  test('standing still → ok with expected values', () => {
    const r = computeCalibration(seq(repeat(standing(), 40), 30));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const c = r.calibration;
    expect(c.centerX).toBeCloseTo(0.5, 2);
    expect(c.hipY).toBeCloseTo(0.5, 2);
    expect(c.kneeY).toBeCloseTo(0.68, 2);
    expect(c.ankleY).toBeCloseTo(0.86, 2);
    expect(c.torsoLen).toBeCloseTo(0.25, 2);
    expect(c.shoulderWidth).toBeCloseTo(0.12, 2);
    expect(c.legRatio).toBeCloseTo(1.44, 2);
  });

  test('fewer than 30 frames → not-enough-frames', () => {
    const r = computeCalibration(seq(repeat(standing(), 29), 30));
    expect(r).toEqual({ ok: false, reason: 'not-enough-frames' });
  });

  test('ankles hidden in most frames → body-not-visible', () => {
    const r = computeCalibration(seq(repeat(hidden(standing(), ANKLES_AND_FEET), 40), 30));
    expect(r).toEqual({ ok: false, reason: 'body-not-visible' });
  });

  test('swaying → moving', () => {
    const poses = Array.from({ length: 40 }, (_, i) => shift(standing(), i % 2 ? 0.03 : -0.03, 0));
    const r = computeCalibration(seq(poses, 30));
    expect(r).toEqual({ ok: false, reason: 'moving' });
  });

  test('calibration is distance-invariant in legRatio', () => {
    const r = computeCalibration(seq(repeat(scaleAbout(standing(), 1.2), 40), 30));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.calibration.legRatio).toBeCloseTo(1.44, 2);
  });
});
