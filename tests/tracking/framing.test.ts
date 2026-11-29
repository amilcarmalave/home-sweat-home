import { describe, expect, test } from 'vitest';
import { framingHint } from '../../src/tracking/framing';
import { ANKLES_AND_FEET, hidden, shift, standing } from '../helpers/poseBuilder';
import type { Landmark } from '../../src/tracking/pose';

const frame = (landmarks: Landmark[]) => ({ t: 0, captureT: 0, landmarks });

describe('framingHint', () => {
  test('null frame → no-body', () => expect(framingHint(null)).toBe('no-body'));
  test('ankles hidden → feet-cut-off', () =>
    expect(framingHint(frame(hidden(standing(), ANKLES_AND_FEET)))).toBe('feet-cut-off'));
  test('ankles at the very bottom edge → feet-cut-off', () =>
    expect(framingHint(frame(shift(standing(), 0, 0.12)))).toBe('feet-cut-off'));
  test('nose hidden → head-cut-off', () =>
    expect(framingHint(frame(hidden(standing(), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10])))).toBe('head-cut-off'));
  test('far left → off-center', () => expect(framingHint(frame(shift(standing(), -0.35, 0)))).toBe('off-center'));
  test('standing centered → null', () => expect(framingHint(frame(standing()))).toBeNull());
});
