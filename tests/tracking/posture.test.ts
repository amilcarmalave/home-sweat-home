import { describe, expect, test } from 'vitest';
import { calibrateOn } from "../helpers/calibrate";
import { DEFAULT_CONFIG } from '../../src/tracking/config';
import { readPosture } from '../../src/tracking/posture';
import type { Landmark } from '../../src/tracking/pose';
import {
  ANKLES_AND_FEET, armsUp, crouching, hidden, prone, proneForward, scaleAbout, shift, squatThrust, standing,
} from '../helpers/poseBuilder';

const cal = calibrateOn();
const frame = (landmarks: Landmark[]) => ({ t: 0, captureT: 0, landmarks });
const read = (lm: Landmark[], cfg = DEFAULT_CONFIG) => readPosture(frame(lm), cal, cfg);

describe('readPosture', () => {
  test('standing → neutral', () => {
    const p = read(standing());
    expect(p.visible).toBe(true);
    expect(p.laneX).toBeCloseTo(0, 5);
    expect(p.crouch).toBe(false);
    expect(p.dive).toBe(false);
    expect(p.armsUp).toBe(false);
  });

  test('step left → negative laneX, clamped', () => {
    expect(read(shift(standing(), -0.09, 0)).laneX).toBeCloseTo(-0.5, 2);
    expect(read(shift(standing(), -0.3, 0)).laneX).toBe(-1);
    expect(read(shift(standing(), 0.3, 0)).laneX).toBe(1);
  });

  test('crouch detected', () => {
    const p = read(crouching());
    expect(p.crouch).toBe(true);
    expect(p.dive).toBe(false);
  });

  test('closer to camera is not a crouch', () => {
    expect(read(scaleAbout(standing(), 1.2)).crouch).toBe(false);
  });

  test('prone is dive in prone mode', () => {
    const p = read(prone());
    expect(p.dive).toBe(true);
    expect(p.crouch).toBe(false);
  });

  test('bending over at the waist is not a dive', () => {
    // Torso horizontal (touching toes), legs straight and standing.
    const bent = shift(standing(), -0.24, 0.24, [0, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22]);
    const p = read(bent);
    expect(p.dive).toBe(false);
  });

  test('forward prone (head toward camera) is dive in prone mode', () => {
    const p = read(proneForward());
    expect(p.dive).toBe(true);
    expect(p.crouch).toBe(false);
  });

  test('crouch is not forward prone', () => {
    expect(read(crouching()).dive).toBe(false);
  });

  test('squat thrust is not a prone dive', () => {
    expect(read(squatThrust()).dive).toBe(false);
  });

  test('prone with ankles hidden still visible', () => {
    const p = read(hidden(prone(), ANKLES_AND_FEET));
    expect(p.visible).toBe(true);
    expect(p.dive).toBe(true);
  });

  test('standing with ankles hidden is not visible', () => {
    expect(read(hidden(standing(), ANKLES_AND_FEET)).visible).toBe(false);
  });

  test('squat thrust is dive only in squatThrust mode', () => {
    expect(read(squatThrust()).dive).toBe(false);
    const p = read(squatThrust(), { ...DEFAULT_CONFIG, diveMode: 'squatThrust' });
    expect(p.dive).toBe(true);
    expect(p.crouch).toBe(false);
  });

  test('plain crouch is not a dive in squatThrust mode', () => {
    const p = read(crouching(), { ...DEFAULT_CONFIG, diveMode: 'squatThrust' });
    expect(p.dive).toBe(false);
    expect(p.crouch).toBe(true);
  });

  test('arms up', () => {
    expect(read(armsUp(standing())).armsUp).toBe(true);
  });
});
