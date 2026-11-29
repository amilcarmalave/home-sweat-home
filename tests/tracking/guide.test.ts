import { describe, expect, test } from 'vitest';
import { GUIDED_SCRIPT, GuideRunner } from '../../src/tracking/guide';
import { replaySegments, type Recording } from '../../src/tracking/recording';
import { calibrateOn } from '../helpers/calibrate';
import { jumpFrames } from '../helpers/moves';
import { repeat, seq, standing } from '../helpers/poseBuilder';

describe('GUIDED_SCRIPT', () => {
  test('is about a minute and a half to two minutes', () => {
    const total = GUIDED_SCRIPT.reduce((a, s) => a + s.durationMs, 0);
    expect(total).toBeGreaterThan(80_000);
    expect(total).toBeLessThan(130_000);
  });

  test('every step has a prompt and a positive duration', () => {
    for (const s of GUIDED_SCRIPT) {
      expect(s.prompt.length).toBeGreaterThan(0);
      expect(s.durationMs).toBeGreaterThan(0);
    }
  });

  test('covers every move the game uses', () => {
    const keys = new Set(GUIDED_SCRIPT.flatMap((s) => Object.keys(s.expect ?? {})));
    for (const k of ['jump', 'bigJump', 'crouch', 'armsUp', 'laneLeft', 'laneRight', 'runState']) expect(keys).toContain(k);
  });
});

describe('GuideRunner', () => {
  const script = [
    { id: 'a', prompt: 'A', durationMs: 1000 },
    { id: 'b', prompt: 'B', durationMs: 2000 },
  ];

  test('walks through steps by time and reports step changes once', () => {
    const g = new GuideRunner(script);
    g.start(100);
    expect(g.tick(100)).toMatchObject({ index: 0, started: true, done: false, remainingMs: 1000 });
    expect(g.tick(600)).toMatchObject({ index: 0, started: false, remainingMs: 500 });
    expect(g.tick(1100)).toMatchObject({ index: 1, started: true });
    expect(g.tick(3099)).toMatchObject({ index: 1, done: false });
    expect(g.tick(3100)).toMatchObject({ done: true });
  });

  test('records each step as a segment with its time window', () => {
    const g = new GuideRunner(script);
    g.start(0);
    g.tick(0);
    g.tick(1000);
    g.tick(3000);
    expect(g.segments).toEqual([
      { id: 'a', prompt: 'A', startT: 0, endT: 1000, expect: undefined },
      { id: 'b', prompt: 'B', startT: 1000, endT: 3000, expect: undefined },
    ]);
  });
});

describe('replaySegments', () => {
  test('counts moves inside each segment window', () => {
    const cal = calibrateOn();
    const still = seq(repeat(standing(), 30), 30, 0);
    const jump = jumpFrames(standing(), 30, 1000, 0, 300).frames;
    const rec: Recording = {
      version: 1, label: 'guided', fps: 30, calibration: cal,
      frames: [...still, ...jump],
      segments: [
        { id: 'still', prompt: 'Stand still', startT: 0, endT: 1000, expect: { jump: 0 } },
        { id: 'jump', prompt: 'Jump!', startT: 1000, endT: 2000, expect: { jump: 1 } },
      ],
    };
    const results = replaySegments(rec);
    expect(results.map((r) => [r.id, r.actual.jump])).toEqual([['still', 0], ['jump', 1]]);
    expect(results.every((r) => r.pass)).toBe(true);
  });
});
