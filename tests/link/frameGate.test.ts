import { expect, test } from 'vitest';
import { FrameGate } from '../../src/link/frameGate';

test('drops frames until the clock is synced', () => {
  const g = new FrameGate();
  expect(g.accept(100, false)).toBe(false);
  expect(g.accept(133, true)).toBe(true);
});

test('drops out-of-order and duplicate frames', () => {
  const g = new FrameGate();
  expect(g.accept(100, true)).toBe(true);
  expect(g.accept(90, true)).toBe(false);
  expect(g.accept(100, true)).toBe(false);
  expect(g.accept(133, true)).toBe(true);
});

test('reset forgets the last timestamp (new phone, new clock)', () => {
  const g = new FrameGate();
  g.accept(5000, true);
  g.reset();
  expect(g.accept(10, true)).toBe(true);
});
