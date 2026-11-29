import { describe, expect, test } from 'vitest';
import { ClockSync } from '../../src/link/clockSync';

describe('ClockSync', () => {
  test('offset from symmetric samples', () => {
    const c = new ClockSync();
    c.addSample(0, 5100, 20);
    expect(c.offset).toBe(5090);
    expect(c.rttMs).toBe(20);
    expect(c.toLocal(6090)).toBe(1000);
  });

  test('one RTT spike barely moves the offset', () => {
    const c = new ClockSync();
    for (let i = 0; i < 10; i++) c.addSample(i * 1000, i * 1000 + 10 + 5090, i * 1000 + 20);
    c.addSample(20000, 20000 + 290 + 5090, 20300); // 300 ms round trip, asymmetric
    expect(Math.abs(c.offset! - 5090)).toBeLessThan(5);
  });

  test('keeps only recent samples', () => {
    const c = new ClockSync();
    for (let i = 0; i < 20; i++) c.addSample(i, i + 10 + 1000, i + 20); // offset 1000
    for (let i = 0; i < 20; i++) c.addSample(100 + i, 100 + i + 10 + 2000, 100 + i + 20); // offset 2000
    expect(c.offset).toBe(2000);
  });

  test('toLocal with no samples is identity', () => {
    const c = new ClockSync();
    expect(c.offset).toBeNull();
    expect(c.toLocal(1234)).toBe(1234);
  });
});
