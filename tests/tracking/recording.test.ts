import { describe, expect, test } from 'vitest';
import { parseRecording, replay, serializeRecording, type Recording } from '../../src/tracking/recording';
import type { PoseFrame } from '../../src/tracking/pose';
import { calibrateOn } from '../helpers/calibrate';
import { jumpFrames } from '../helpers/moves';
import { crouching, repeat, seq, shift, standing } from '../helpers/poseBuilder';

const cal = calibrateOn();

function syntheticRecording(): Recording {
  const frames: PoseFrame[] = [...seq(repeat(standing(), 10), 30)];
  const next = () => frames.at(-1)!.captureT + 1000 / 30;
  frames.push(...jumpFrames(standing(), 30, next(), 0, 300).frames);
  frames.push(...seq(repeat(crouching(), 10), 30, next()));
  frames.push(...seq(repeat(standing(), 10), 30, next()));
  frames.push(...seq(repeat(shift(standing(), -0.09, 0), 10), 30, next()));
  frames.push(...seq(repeat(standing(), 10), 30, next()));
  return { version: 1, label: 'mixed', fps: 30, calibration: cal, frames };
}

describe('recording', () => {
  test('serialize → parse round-trips with 4-decimal rounding', () => {
    const rec = syntheticRecording();
    const json = serializeRecording(rec);
    const parsed = parseRecording(json);
    expect(parsed.label).toBe('mixed');
    expect(parsed.frames).toHaveLength(rec.frames.length);
    expect(parsed.frames[1].captureT).toBe(33.3333);
    expect(serializeRecording(parsed)).toBe(json);
  });

  test('parse rejects other versions', () => {
    const json = JSON.stringify({ ...syntheticRecording(), version: 2 });
    expect(() => parseRecording(json)).toThrow('Unsupported recording version');
  });

  test('replay counts synthetic moves', () => {
    expect(replay(syntheticRecording())).toEqual({
      jump: 1, bigJump: 0, dive: 0, punch: 0, crouch: 1, armsUp: 0, laneLeft: 1, laneRight: 0, maxRunPace: 0,
    });
  });

  test('replay honors config overrides', () => {
    // An impossible crouch threshold means no crouch is ever detected.
    expect(replay(syntheticRecording(), { crouchKneeGapRatio: 0 }).crouch).toBe(0);
  });
});
