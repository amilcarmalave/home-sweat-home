import { describe, expect, test } from 'vitest';
import { decodeFrame, encodeFrame, parseMessage } from '../../src/link/protocol';
import { standing } from '../helpers/poseBuilder';

const f = { t: 5030, captureT: 5000, landmarks: standing() };

describe('protocol', () => {
  test('encode → decode round-trips a frame with clock conversion', () => {
    const m = encodeFrame(f);
    if (m.type !== 'frame') throw new Error('expected frame');
    const back = decodeFrame(m, (t) => t - 1000);
    expect(back.t).toBe(4030);
    expect(back.captureT).toBe(4000);
    expect(back.landmarks).toHaveLength(33);
    back.landmarks.forEach((l, i) => {
      expect(l.x).toBeCloseTo(f.landmarks[i].x, 4);
      expect(l.y).toBeCloseTo(f.landmarks[i].y, 4);
      expect(l.visibility).toBeCloseTo(f.landmarks[i].visibility, 4);
    });
  });

  test('frame message is compact', () => {
    expect(JSON.stringify(encodeFrame(f)).length).toBeLessThan(1500);
  });

  test.each([null, 42, 'x', {}, { type: 'frame', t: 1, c: 1, d: [1, 2] }, { type: 'nope' },
    { type: 'ping', id: 'a', t: 1 }, { type: 'frame', t: 1, c: 1, d: Array(132).fill('x') },
    { type: 'status', fps: 30, procMs: 12, lens: 'x' }])(
    'parseMessage rejects %j', (raw) => {
      expect(parseMessage(raw)).toBeNull();
    });

  test('parseMessage accepts each valid message type', () => {
    const valid = [
      encodeFrame(f),
      { type: 'noPose', t: 1 },
      { type: 'ping', id: 1, t: 2 },
      { type: 'pong', id: 1, t: 2, remoteT: 3 },
      { type: 'status', fps: 30, procMs: 12, lens: 'back ultra wide', aspect: 0.75 },
      { type: 'busy' },
    ];
    for (const m of valid) expect(parseMessage(JSON.parse(JSON.stringify(m)))).toEqual(m);
  });
});
