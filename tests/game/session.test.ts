import { describe, expect, test } from 'vitest';
import type { ActionFrame, GameAction } from '../../src/input/actions';
import { makeBot } from '../helpers/runnerBot';
import { buildTrack } from '../../src/game/content';
import { SESSIONS, transitionBetween } from '../../src/game/session';
import { RunnerSim, type GameEvent } from '../../src/game/sim';

const DT = 1 / 30;
const frame = (a: GameAction[] = []): ActionFrame => ({ events: a.map((action) => ({ action, t: 0, source: 'bot' })), crouchHeld: false, effort: 0.3, lane: null, tracked: true });

/** A decent (not perfect) player: dodges walls, jumps hurdles, ducks bars, uses arms up, fights bosses. */

describe('the 20-minute session', () => {
  const full = SESSIONS.full;

  test('alternates outdoors and indoors: shrink, grow, shrink, grow', () => {
    const t = full.stages.slice(1).map((st, i) => transitionBetween(full.stages[i], st));
    expect(t).toEqual(['shrink', 'grow', 'shrink', 'grow']);
  });

  test('every stage has a boss, rare finds and all three heights', () => {
    for (const st of full.stages) {
      const tr = buildTrack(st);
      expect(st.boss).not.toBeNull();
      expect(tr.specials.length).toBeGreaterThanOrEqual(3);
      expect(tr.obstacles.some((o) => o.base + (o.def.top ?? 0) >= 2.5 && (o.def.ride || o.def.ramp))).toBe(true);
    }
    expect(full.stages[0].sections[0].pace).toBeLessThan(1);
    expect(full.stages[full.stages.length - 1].after?.length).toBeGreaterThan(0);
  });

  test('a decent player gets through all of it in about 20 minutes, never stuck', () => {
    const sim = new RunnerSim({ stages: full.stages });
    const bot = makeBot();
    const ev: GameEvent[] = [];
    let t = 0;
    for (; t < 40 * 60 && sim.phase !== 'finished'; t += DT) {
      sim.step(DT, bot(sim));
      ev.push(...sim.drainEvents());
    }
    const minutes = t / 60;
    const bosses = ev.filter((e) => e.type === 'bossStart').length;
    const caught = ev.filter((e) => e.type === 'caught').length;
    // eslint-disable-next-line no-console
    console.log(`session: ${minutes.toFixed(1)} min, score ${Math.round(sim.score)}, bosses beaten ${sim.bossesBeaten}/${bosses}, stumbles ${sim.stumbles}, caught ${caught}, specials ${ev.filter((e) => e.type === 'special').length}`);
    expect(sim.phase).toBe('finished');
    expect(bosses).toBe(5);
    expect(minutes).toBeGreaterThan(17);
    expect(minutes).toBeLessThan(24);
    expect(sim.bossesBeaten).toBeGreaterThanOrEqual(4);
  });
});
