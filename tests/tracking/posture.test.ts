import { describe, expect, test } from 'vitest';
import { calibrateOn } from "../helpers/calibrate";
import { DEFAULT_CONFIG } from '../../src/tracking/config';
import { readPosture } from '../../src/tracking/posture';
import type { Landmark } from '../../src/tracking/pose';
import {
  ANKLES_AND_FEET, armsOut, armsUp, crouching, shield, hidden, prone, proneForward, scaleAbout, shift, squatThrust, standing,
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

  test('standing with feet out of view is still tracked (knees suffice)', () => {
    expect(read(hidden(standing(), ANKLES_AND_FEET)).visible).toBe(true);
  });

  test('nothing below the shoulders visible → not visible', () => {
    expect(read(hidden(standing(), [23, 24, 25, 26, 27, 28, 29, 30, 31, 32])).visible).toBe(false);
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

  test('lanes are centered on the camera picture, not the calibration spot', () => {
    const offCenterCal = calibrateOn(shift(standing(), 0.25, 0));
    expect(readPosture(frame(standing()), offCenterCal, DEFAULT_CONFIG).laneX).toBeCloseTo(0, 5);
  });

  test('deep crouch with feet out of view is visible and a crouch', () => {
    const p = read(hidden(crouching(), ANKLES_AND_FEET));
    expect(p.visible).toBe(true);
    expect(p.crouch).toBe(true);
  });

  test('arms out (T-pose) is armsOut only', () => {
    const p = read(armsOut(standing()));
    expect(p.armsOut).toBe(true);
    expect(p.shield).toBe(false);
    expect(p.armsUp).toBe(false);
  });

  test('forearms up in front of the face is shield only', () => {
    const p = read(shield(standing()));
    expect(p.shield).toBe(true);
    expect(p.armsOut).toBe(false);
    expect(p.armsUp).toBe(false);
  });

  test('arms down, arms up are neither out nor shield', () => {
    for (const lm of [standing(), armsUp(standing())]) {
      const p = read(lm);
      expect(p.armsOut).toBe(false);
      expect(p.shield).toBe(false);
    }
  });

  test('arm poses survive being closer to the camera and the jog bounce', () => {
    expect(read(scaleAbout(armsOut(standing()), 1.2)).armsOut).toBe(true);
    expect(read(shift(shield(standing()), 0, -0.03)).shield).toBe(true);
  });

  test('arms up', () => {
    expect(read(armsUp(standing())).armsUp).toBe(true);
  });
});
