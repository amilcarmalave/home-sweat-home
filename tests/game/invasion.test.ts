import { describe, expect, test } from 'vitest';
import type { ActionFrame, GameAction } from '../../src/input/actions';
import type { Section, SectionBuilder, StageDef } from '../../src/game/content';
import { dealPlace, rate } from '../../src/game/dealer';
import { ALIENS_IN, ALIENS_OUT, EXPERT_IN, EXPERT_OUT } from '../../src/game/patterns';
import { RunnerSim, TUNE, type GameEvent } from '../../src/game/sim';
import { makeBot } from '../helpers/runnerBot';

const DT = 1 / 60;
const frame = (a: GameAction[] = [], crouchHeld = false): ActionFrame => ({ events: a.map((action) => ({ action, t: 0, source: 't' })), crouchHeld, effort: 0, lane: null, tracked: true });

function stage(build: (s: SectionBuilder) => void, setting: 'outdoor' | 'indoor' = 'outdoor', beats = 30): StageDef {
  return { id: 't', name: 'T', setting, sizeLabel: '', baseSpeed: 12, bpm: 120, runway: 30, sections: [{ id: 'x', beats, build }], boss: null, bossBeats: 0, specialName: 'p', specialKind: 'parcel' };
}

function run(st: StageDef, policy: (s: RunnerSim) => ActionFrame = () => frame(), until?: number) {
  const sim = new RunnerSim({ stages: [st] });
  const ev: GameEvent[] = [];
  for (let t = 0; t < 90 && sim.phase !== 'finished' && (until === undefined || sim.d < until); t += DT) {
    sim.step(DT, policy(sim));
    ev.push(...sim.drainEvents());
  }
  return { sim, ev };
}

const once = (when: (s: RunnerSim) => boolean, a: GameAction, held = false) => {
  let done = false;
  return (s: RunnerSim) => {
    if (!done && s.phase === 'running' && when(s)) {
      done = true;
      return frame([a], held);
    }
    return frame([], held && done);
  };
};

describe('fighting the invasion', () => {
  test('jump on a Grabber: it pops, counts, and says something', () => {
    const { sim, ev } = run(
      stage((s) => s.mover('grabber', 0, 6, -3)),
      once((s) => s.dyn.some((o) => o.kind === 'grabber' && (o.z - s.d) / (s.speed - o.vz) < 0.22), 'jump'),
      30 + 6 * 6 + 10,
    );
    const pop = ev.find((e) => e.type === 'stomp');
    expect(pop && 'quip' in pop && pop.quip).toBeTruthy();
    expect(sim.popped).toBe(1);
    expect(ev.some((e) => e.type === 'hit')).toBe(false);
  });

  test('slide under the trench-coat stack and it topples', () => {
    const { sim, ev } = run(stage((s) => s.ob('grabstack', 0, 3)), once((s) => s.d > 30 + 18 - 3, 'crouch'), 30 + 18 + 6);
    expect(ev.some((e) => e.type === 'stomp' && e.label === 'TOPPLED!')).toBe(true);
    expect(sim.popped).toBe(1);
  });

  test('run through a beam to rescue your neighbour; miss them and they are taken', () => {
    let r = run(stage((s) => s.ob('abductee', 0, 3)), undefined, 30 + 18 + 6);
    expect(r.ev.some((e) => e.type === 'rescue')).toBe(true);
    expect(r.sim.rescued).toBe(1);
    r = run(stage((s) => s.ob('abductee', 1, 3)), undefined, 30 + 18 + 6);
    expect(r.ev.some((e) => e.type === 'abducted')).toBe(true);
  });

  test('a tractor beam hits you; with the umbrella, arms up bounces it back', () => {
    let r = run(stage((s) => s.mover('beam', 0, 6, -6)), undefined, 30 + 36 + 8);
    expect(r.ev.some((e) => e.type === 'hit')).toBe(true);
    r = run(
      stage((s) => { s.power(0, 1, 'umbrella'); s.mover('beam', 0, 8, -6); }),
      once((s) => s.power === 'umbrella' && s.dyn.some((o) => o.kind === 'beam' && o.z - s.d < 10), 'boost'),
      30 + 48 + 8,
    );
    expect(r.ev.some((e) => e.type === 'reflect')).toBe(true);
    expect(r.ev.some((e) => e.type === 'hit')).toBe(false);
  });

  test('the Agency mallet: arms up bonks the Grabber in front of you', () => {
    const r = run(
      stage((s) => { s.power(0, 1, 'mallet'); s.mover('grabber', 0, 8, -4); }),
      once((s) => s.power === 'mallet' && s.dyn.some((o) => o.kind === 'grabber' && o.z - s.d < 4 && o.z > s.d), 'boost'),
      30 + 48 + 8,
    );
    expect(r.ev.some((e) => e.type === 'stomp' && e.label === 'BONK!')).toBe(true);
    expect(r.sim.popped).toBe(1);
    expect(r.ev.some((e) => e.type === 'hit')).toBe(false);
  });
});

describe('the expert tier', () => {
  test('expert patterns rate as tier 4 and are only dealt late in a run', () => {
    for (const s of [...EXPERT_OUT, ...EXPERT_IN]) expect(rate(s).tier).toBe(4);
    const expertIn = (n: number) => [1, 2, 3, 4].some((seed) => dealPlace(n, seed).sections.some((s) => s.expert));
    expect(expertIn(0) || expertIn(1) || expertIn(2) || expertIn(3)).toBe(false);
    expect(expertIn(9) || expertIn(10)).toBe(true);
  });

  test('the invasion shows up early and grows', () => {
    const aliens = (n: number) => [1, 2, 3, 4].reduce((a, seed) => a + dealPlace(n, seed).sections.filter((s) => [...ALIENS_OUT, ...ALIENS_IN].some((x) => s.id.startsWith(x.id))).length, 0);
    expect(aliens(0) + aliens(1)).toBeGreaterThan(0);
    expect(aliens(9) + aliens(10)).toBeGreaterThan(aliens(0) + aliens(1));
  });

  const fair = (list: Section[], setting: 'outdoor' | 'indoor') =>
    test.each(list.map((s) => [s.id, s] as const))(`%s: a decent player gets through (≤ 1 stumble)`, (_id, sec) => {
      const bot = makeBot(0);
      const st = stage((b) => sec.build(b), setting, sec.beats + 10);
      const sim = new RunnerSim({ stages: [st] });
      for (let t = 0; t < 60 && sim.phase !== 'finished'; t += 1 / 30) {
        sim.step(1 / 30, bot(sim));
        sim.drainEvents();
      }
      expect(sim.phase).toBe('finished');
      expect(sim.stumbles).toBeLessThanOrEqual(1);
      expect(sim.timesCaught).toBe(0);
      expect(TUNE.warnTime).toBeGreaterThan(1.5);
    });
  fair(EXPERT_OUT, 'outdoor');
  fair(EXPERT_IN, 'indoor');
  fair(ALIENS_OUT, 'outdoor');
  fair(ALIENS_IN, 'indoor');
});
