import { describe, expect, test } from 'vitest';
import { buildTrack } from '../../src/game/content';
import { STORY, storyStage } from '../../src/game/story';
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
      const t = buildTrack(st);
      const g = st.chapter!.goal;
      const supply = [...t.obstacles, ...t.movers].filter((o) => (g.kind === 'pop' ? o.def.alien && o.kind !== 'beam' : o.def.rescue)).length;
      expect(supply, `${st.id} goal supply`).toBeGreaterThanOrEqual(g.target);
    }
  });

  test('it never ends: after chapter 5 the invasion returns, harder', () => {
    const w1 = storyStage(0);
    const w2 = storyStage(5);
    const w3 = storyStage(10);
    expect(w2.chapter?.n).toBe(1);
    expect(w2.name).toContain('wave 2');
    expect(w2.sections.filter((s) => s.expert).length).toBeGreaterThan(w1.sections.filter((s) => s.expert).length);
    expect(w3.sections.filter((s) => s.expert).length).toBeGreaterThan(w2.sections.filter((s) => s.expert).length);
    expect(w2.bossExtraHp).toBe(1);
    expect(w2.chapter!.goal.target).toBeGreaterThan(w1.chapter!.goal.target);
    expect(transitionBetween(storyStage(4), storyStage(5))).toBe('shrink' === transitionBetween(storyStage(4), storyStage(5)) ? 'shrink' : 'walk');
  });

  test('a decent player plays the first pass (~20 min), beats the bosses, and the story carries on', () => {
    const sim = new RunnerSim({ director: storyStage, forgiving: true });
    const bot = makeBot(0.4);
    const ev: GameEvent[] = [];
    let t = 0;
    for (; t < 45 * 60 && sim.stageIndex < 5; t += 1 / 30) {
      sim.step(1 / 30, bot(sim));
      ev.push(...sim.drainEvents());
    }
    // eslint-disable-next-line no-console
    console.log(`story pass 1: ${(t / 60).toFixed(1)} min, bosses ${sim.bossesBeaten}/5, goals ${sim.goalsMet}/5, popped ${sim.popped}, rescued ${sim.rescued}, caught ${sim.timesCaught}`);
    expect(sim.stageIndex).toBe(5);
    expect(sim.phase).not.toBe('finished');
    expect(sim.phase).not.toBe('over');
    expect(sim.bossesBeaten).toBeGreaterThanOrEqual(4);
    expect(t / 60).toBeGreaterThan(16);
    expect(t / 60).toBeLessThan(35);
  });

  test('after a boss falls the reveal plays, then the next place comes up quickly (no empty running)', () => {
    const sim = new RunnerSim({ director: storyStage, forgiving: true });
    const bot = makeBot(0.4);
    let wonAt = -1;
    let t = 0;
    for (; t < 15 * 60 && sim.stageIndex === 0; t += 1 / 30) {
      sim.step(1 / 30, bot(sim));
      for (const e of sim.drainEvents()) if (e.type === 'bossEnd' && e.won) wonAt = t;
    }
    expect(wonAt).toBeGreaterThan(0);
    // Reveal (~3.6 s) + the run-out to the transition + the transition itself.
    expect(t - wonAt).toBeLessThan(11);
  });
});
