import { describe, expect, test } from 'vitest';
import { describeCameraError, toPoseFrame } from '../../src/tracking/poseSource';

describe('toPoseFrame', () => {
  test('mirrors x and keeps y', () => {
    const f = toPoseFrame([{ x: 0.2, y: 0.3, z: 0.1, visibility: 0.9 }], 100, 130);
    expect(f.landmarks[0].x).toBeCloseTo(0.8, 6);
    expect(f.landmarks[0].y).toBe(0.3);
    expect(f.landmarks[0].z).toBe(0.1);
    expect(f.landmarks[0].visibility).toBe(0.9);
    expect(f.captureT).toBe(100);
    expect(f.t).toBe(130);
  });

  test('defaults missing visibility to 0', () => {
    expect(toPoseFrame([{ x: 0.5, y: 0.5, z: 0 }], 0, 0).landmarks[0].visibility).toBe(0);
  });
});

describe('describeCameraError', () => {
  test.each([
    ['NotAllowedError', 'Camera permission blocked'],
    ['NotReadableError', 'Camera is busy'],
    ['NotFoundError', 'No camera found'],
  ])('%s gives a specific title', (name, title) => {
    const err = new DOMException('x', name);
    const d = describeCameraError(err);
    expect(d.title).toBe(title);
    expect(d.detail.length).toBeGreaterThan(10);
  });

  test('busy camera detail names the usual culprits', () => {
    expect(describeCameraError(new DOMException('x', 'NotReadableError')).detail).toMatch(/Teams|Zoom/);
  });

  test('unknown error includes its message', () => {
    const d = describeCameraError(new Error('GPU exploded'));
    expect(d.title).toBe("Couldn't start the camera");
    expect(d.detail).toContain('GPU exploded');
  });

  test('non-Error values are handled', () => {
    expect(describeCameraError('weird').detail).toContain('weird');
  });
});

describe('MediaPipe asset URLs', () => {
  test('wasm URL is pinned to the installed tasks-vision version', async () => {
    const { readFileSync } = await import('node:fs');
    const { MEDIAPIPE_VERSION, DEFAULT_WASM_URL } = await import('../../src/tracking/poseSource');
    const pkg = JSON.parse(readFileSync('node_modules/@mediapipe/tasks-vision/package.json', 'utf8'));
    expect(MEDIAPIPE_VERSION).toBe(pkg.version);
    expect(DEFAULT_WASM_URL).toContain(`@mediapipe/tasks-vision@${pkg.version}/wasm`);
  });
});

describe('frameDue', () => {
  test('caps the processing rate', async () => {
    const { frameDue } = await import('../../src/tracking/poseSource');
    expect(frameDue(0, 20, 30)).toBe(false);
    expect(frameDue(0, 32, 30)).toBe(true);
    expect(frameDue(null, 0, 30)).toBe(true);
    expect(frameDue(0, 1, undefined)).toBe(true);
  });
});
