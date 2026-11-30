import { describe, expect, test } from 'vitest';
import type { ActionFrame, GameAction } from '../../src/input/actions';
import type { StageDef } from '../../src/game/content';
import { STORY } from '../../src/game/story';
import { RunnerSim, TUNE, type GameEvent } from '../../src/game/sim';

const frame = (effort = 0, actions: GameAction[] = [], lane: -1 | 0 | 1 | null = null): ActionFrame => ({
  events: actions.map((action) => ({ action, t: 0, source: 'test' })),
  crouchHeld: false,
  effort,
  lane,
  tracked: true,
});

/** Chapter 1 cut down to one section (no boss), running from the start. */
function simAt(sectionId: string): RunnerSim {
  const ch1 = STORY[0];
  const sec = ch1.sections.find((s) => s.id === sectionId)!;
  const stage: StageDef = { ...ch1, sections: [sec], boss: null };
  const sim = new RunnerSim({ stages: [stage, STORY[1]] });
  for (let i = 0; i < 100 && sim.phase === 'countdown'; i++) sim.step(1 / 30, frame());
  return sim;
}

function run(sim: RunnerSim, seconds: number, f: (s: RunnerSim) => ActionFrame, until?: (s: RunnerSim) => boolean): GameEvent[] {
  const ev: GameEvent[] = [];
  for (let t = 0; t < seconds && !until?.(sim); t += 1 / 30) {
    sim.step(1 / 30, f(sim));
    ev.push(...sim.drainEvents());
  }
  return ev;
}

describe('moments: different moves than dodging', () => {
  test('freeze: stop dead and hold still and the scanner passes you by', () => {
    const sim = simAt('act-natural');
    const ev = run(sim, 20, (s) => frame(s.moment ? 0 : 0.5), (s) => s.d > s.track.moments[0].z + 30);
    const steps = ev.filter((e) => e.type === 'freeze').map((e) => (e as { step: string }).step);
    expect(steps).toEqual(['warn', 'scan', 'clear']);
    expect(ev.some((e) => e.type === 'hit')).toBe(false);
  });

  test('freeze: move while it looks and you are spotted', () => {
    const sim = simAt('act-natural');
    const ev = run(sim, 20, (s) => (s.moment?.step === 'scan' && s.moment.t > 0.6 ? frame(0, ['laneLeft']) : frame()), (s) => s.d > s.track.moments[0].z + 30);
    expect(ev.filter((e) => e.type === 'freeze').map((e) => (e as { step: string }).step)).toEqual(['warn', 'scan', 'spotted']);
    expect(ev.some((e) => e.type === 'hit')).toBe(true);
  });

  test('freeze: you really stop, and set off again afterwards', () => {
    const sim = simAt('act-natural');
    run(sim, 20, () => frame(), (s) => s.moment?.step === 'scan');
    expect(sim.speed).toBeLessThan(0.5);
    run(sim, 20, () => frame(), (s) => !s.moment);
    run(sim, 2, () => frame());
    expect(sim.speed).toBeGreaterThan(sim.stage.baseSpeed * 0.8);
  });

  test('push: running in place hard shoves it clear much faster than not trying', () => {
    const time = (effort: number) => {
      const sim = simAt('jump-start');
      run(sim, 30, () => frame(), (s) => !!s.moment);
      let t = 0;
      const ev: GameEvent[] = [];
      for (; t < 60 && sim.moment; t += 1 / 30) {
        sim.step(1 / 30, frame(effort));
        ev.push(...sim.drainEvents());
      }
      return { t, ev };
    };
    const hard = time(1);
    const lazy = time(0);
    expect(hard.t).toBeLessThan(4.5);
    expect(hard.ev.some((e) => e.type === 'push' && e.step === 'help')).toBe(false);
    // Not trying: Monday lends a hand, so it never gets stuck.
    expect(lazy.ev.some((e) => e.type === 'push' && e.step === 'help')).toBe(true);
    expect(lazy.t).toBeGreaterThan(hard.t * 2);
    expect(lazy.t).toBeLessThan(TUNE.pushHelp + 8);
  });

  test('choice: the lane you are in answers', () => {
    for (const [lane, pick] of [[-1, -1], [0, 0], [1, 1]] as const) {
      const sim = simAt('the-offer');
      const ev = run(sim, 30, () => frame(0, [], lane), (s) => 'offer' in s.choices);
      expect(sim.choices.offer).toBe(pick);
      expect(ev.find((e) => e.type === 'choice')).toMatchObject({ id: 'offer', pick });
      expect(STORY[0].chapter!.choices!.offer[pick + 1].length).toBeGreaterThan(0);
    }
  });

  test('breather: you get to jog it off', () => {
    const sim = simAt('the-offer');
    run(sim, 30, () => frame(), (s) => s.d > s.track.moments[0].z - 10);
    expect(sim.speed).toBeLessThan(sim.stage.baseSpeed * 0.8);
  });

  test('side view: one lane, steps are ignored, jumps still work', () => {
    const sim = simAt('back-yards');
    run(sim, 10, () => frame(), (s) => s.sideView);
    const ev = run(sim, 3, (s) => frame(0, s.grounded ? ['laneLeft', 'jump'] : ['laneLeft']));
    expect(sim.lane).toBe(0);
    expect(ev.some((e) => e.type === 'jump')).toBe(true);
    expect(ev.some((e) => e.type === 'sideView' && e.on)).toBe(true);
  });

  test('shrink: you run straight through your pet door, no stopping for a saucer', () => {
    const sim = simAt('notes');
    const ev = run(sim, 60, () => frame(), (s) => s.stageIndex === 1);
    expect(ev.some((e) => e.type === 'beam' && e.transition === 'shrink')).toBe(true);
    expect(sim.stageIndex).toBe(1);
    expect(sim.y).toBe(0);
    expect(sim.grounded).toBe(true);
    expect(sim.speed).toBeGreaterThan(sim.stage.baseSpeed * 0.8);
  });

  test('chapters 1 and 2 each use every kind of moment, a breather, and lines for all of it', () => {
    for (const st of STORY.slice(0, 2)) {
      const kinds = new Set(st.sections.flatMap((sec) => {
        const ks: string[] = [];
        sec.build({ ob() {}, mover() {}, convoy() {}, chain: () => 0, coins() {}, arcOver() {}, special() {}, power() {}, zone() {}, moment: (_b, m) => void ks.push(m.kind) });
        return ks;
      }));
      expect([...kinds].sort(), st.id).toEqual(['choice', 'freeze', 'push', 'side']);
      expect(st.sections.some((s) => s.breather), st.id).toBe(true);
      const ml = st.chapter!.moments!;
      for (const k of ['freeze', 'cleared', 'spotted', 'push', 'pushHelp', 'pushed', 'side'] as const) expect(ml[k]?.length, `${st.id} ${k}`).toBeGreaterThan(0);
    }
  });

  test('the cat works like the scanner', () => {
    const ch2 = STORY[1];
    const stage: StageDef = { ...ch2, sections: [ch2.sections.find((s) => s.id === 'cat-nap')!], boss: null };
    const sim = new RunnerSim({ stages: [stage] });
    const ev = run(sim, 25, (s) => frame(s.moment ? 0 : 0.5), (s) => s.d > s.track.moments[0].z + 30);
    expect(ev.filter((e) => e.type === 'freeze').map((e) => (e as { step: string }).step)).toEqual(['warn', 'scan', 'clear']);
  });
});
