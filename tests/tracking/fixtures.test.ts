/**
 * Replays owner-recorded moves (tests/fixtures/recordings/*.json, downloaded
 * from the tracking test page) and checks the detector's counts against the
 * `expected` field filled in by hand.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { parseRecording, replay, replaySegments } from '../../src/tracking/recording';

const dir = join(process.cwd(), 'tests', 'fixtures', 'recordings');
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

describe('recorded moves', () => {
  if (files.length === 0) {
    test.skip('no recordings yet', () => {});
    return;
  }

  test.each(files)('%s', (file) => {
    const rec = parseRecording(readFileSync(join(dir, file), 'utf8'));
    const summary = replay(rec);
    for (const [key, value] of Object.entries(rec.expected ?? {})) {
      expect(summary[key as keyof typeof summary], key).toBe(value);
    }
    const failed = replaySegments(rec).filter((r) => !r.pass);
    expect(failed.map((r) => `${r.id}: expected ${JSON.stringify(r.expect)}, got ${JSON.stringify(r.actual)}`)).toEqual([]);
  });
});
