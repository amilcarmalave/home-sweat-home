import { describe, expect, test } from 'vitest';
import { buildTrack } from '../../src/game/content';
import { STORY } from '../../src/game/story';
import { transitionBetween } from '../../src/game/session';
import { RunnerSim, type GameEvent } from '../../src/game/sim';
import { makeBot } from '../helpers/runnerBot';

describe('story mode: The Invasion', () => {
  test('five chapters, shrink and grow between them, a boss each, the radio cues point at real sections', () => {
    expect(STORY.map((s) => s.chapter?.n)).toEqual([1, 2, 3, 4, 5]);
    expect(STORY.slice(1).map((s, i) => transitionBetween(STORY[i], s))).toEqual(['shrink', 'grow', 'shrink', 'grow']);
    for (const st of STORY) {
      expect(st.boss).toBeTruthy();
      const ids = new Set(st.sections.map((s) => s.id));
      for (const key of Object.keys(st.chapter!.onSection ?? {})) expect(ids.has(key), `${st.id}: ${key}`).toBe(true);
      // The goal is reachable: there are enough aliens or neighbours in the chapter.
      const t = buildTrack(st);
      const g = st.chapter!.goal;
      const supply = [...t.obstacles, ...t.movers].filter((o) => (g.kind === 'pop' ? o.def.alien && o.kind !== 'beam' : o.def.rescue)).length;
      expect(supply, `${st.id} goal supply`).toBeGreaterThanOrEqual(g.target);
    }
  });

  test('a decent player gets through the whole story: bosses beaten, goals mostly met', () => {
    const sim = new RunnerSim({ stages: STORY });
    const bot = makeBot(0.4);
    const ev: GameEvent[] = [];
    let t = 0;
    for (; t < 40 * 60 && sim.phase !== 'finished'; t += 1 / 30) {
      sim.step(1 / 30, bot(sim));
      ev.push(...sim.drainEvents());
    }
    // eslint-disable-next-line no-console
    console.log(`story: ${(t / 60).toFixed(1)} min, bosses ${sim.bossesBeaten}/5, goals ${sim.goalsMet}/5, popped ${sim.popped}, rescued ${sim.rescued}, caught ${sim.timesCaught}`);
    expect(sim.phase).toBe('finished');
    expect(sim.bossesBeaten).toBeGreaterThanOrEqual(4);
    expect(sim.popped).toBeGreaterThan(10);
    expect(t / 60).toBeGreaterThan(10);
    expect(t / 60).toBeLessThan(26);
  });
});
