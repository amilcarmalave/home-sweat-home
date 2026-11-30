import { describe, expect, test } from 'vitest';
import type { ActionFrame, GameAction } from '../../src/input/actions';
import { makeBot } from '../helpers/runnerBot';
import { buildTrack } from '../../src/game/content';
import { dealPlace, difficultyAt, rate } from '../../src/game/dealer';
import { transitionBetween } from '../../src/game/session';
import { RunnerSim, type GameEvent } from '../../src/game/sim';

const DT = 1 / 30;
const frame = (a: GameAction[] = []): ActionFrame => ({ events: a.map((action) => ({ action, t: 0, source: 'bot' })), crouchHeld: false, effort: 0.3, lane: null, tracked: true });

describe('the dealer', () => {
  test('places rotate street / room / street / room, with a boss every third place', () => {
    const places = Array.from({ length: 9 }, (_, n) => dealPlace(n, 3));
    expect(places.map((p) => p.setting)).toEqual(['outdoor', 'indoor', 'outdoor', 'indoor', 'outdoor', 'indoor', 'outdoor', 'indoor', 'outdoor']);
    expect(places.map((p) => !!p.boss)).toEqual([false, false, true, false, false, true, false, false, true]);
    const tr = places.slice(1).map((p, i) => transitionBetween(places[i], p));
    expect(new Set(tr)).toEqual(new Set(['shrink', 'grow']));
  });

  test('it gets harder: later places deal harder patterns and shorter breathers', () => {
    const avgTier = (n: number) => {
      const t = [0, 1, 2, 3].map((seed) => dealPlace(n, seed).sections.filter((s) => !s.id.startsWith('breather')).map((s) => rate(s).tier));
      const all = t.flat();
      return all.reduce((a, b) => a + b, 0) / all.length;
    };
    expect(difficultyAt(0)).toBe(0);
    expect(difficultyAt(12)).toBe(1);
    expect(avgTier(8)).toBeGreaterThan(avgTier(0) + 0.3);
  });

  test('every place has a sustained high route and lands on its length', () => {
    for (let n = 0; n < 8; n++) {
      const p = dealPlace(n, 11);
      expect(p.sections.some((s) => rate(s).platform)).toBe(true);
      const t = buildTrack(p);
      expect(t.length).toBeGreaterThan(600);
    }
  });
});


describe('an endless run', () => {
  test('getting caught ends it; keep going costs points and runs on', () => {
    const mugs = (n: number) => ({ ...dealPlace(n, 1), sections: [{ id: 'm', beats: 30, build: (b: import('../../src/game/content').SectionBuilder) => [0, 4].forEach((x) => b.ob('mug', 0, x)) }] });
    const sim = new RunnerSim({ director: mugs });
    sim.score = 5000;
    const ev: GameEvent[] = [];
    for (let t = 0; t < 30 && sim.phase !== 'over'; t += DT) {
      sim.step(DT, frame());
      ev.push(...sim.drainEvents());
    }
    expect(sim.phase).toBe('over');
    expect(ev.some((e) => e.type === 'runOver')).toBe(true);
    const cost = sim.keepGoingCost;
    const before = sim.score;
    sim.keepGoing();
    expect(sim.phase).toBe('running');
    expect(sim.score).toBe(Math.max(0, before - cost));
  });

  test('a decent player keeps going for 15 minutes; caught = run over, keep going pays to continue', () => {
    const sim = new RunnerSim({ director: (n) => dealPlace(n, 5) });
    const bot = makeBot();
    const ev: GameEvent[] = [];
    let overs = 0;
    for (let t = 0; t < 15 * 60; t += DT) {
      if (sim.phase === 'over') {
        overs++;
        const before = sim.score;
        sim.keepGoing();
        expect(sim.score).toBeLessThan(before + 1);
      }
      sim.step(DT, bot(sim));
      ev.push(...sim.drainEvents());
    }
    // eslint-disable-next-line no-console
    console.log(`endless 15 min: ${sim.stageIndex + 1} places, ${(sim.distance / 1000).toFixed(1)} km, bosses ${sim.bossesBeaten}, runs over ${overs}, stumbles ${sim.stumbles}, incoming ${ev.filter((e) => e.type === 'incoming').length}`);
    expect(sim.stageIndex).toBeGreaterThanOrEqual(8);
    expect(ev.filter((e) => e.type === 'incoming').length).toBeGreaterThan(40);
    expect(ev.some((e) => e.type === 'runOver')).toBe(overs > 0);
    expect(sim.phase === 'running' || sim.phase === 'beam' || sim.phase === 'over').toBe(true);
  });
});
