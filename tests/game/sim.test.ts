import { describe, expect, test } from 'vitest';
import type { ActionFrame, GameAction } from '../../src/input/actions';
import { KINDS, STAGES, buildTrack, kindOf, type Chunk, type KindId, type StageDef } from '../../src/game/content';
import { RunnerSim, TUNE, type GameEvent } from '../../src/game/sim';

const DT = 1 / 60;

function frame(actions: GameAction[] = [], crouchHeld = false, effort = 0): ActionFrame {
  return { events: actions.map((action) => ({ action, t: 0, source: 'test' })), crouchHeld, effort, lane: null, tracked: true };
}

/** One-obstacle stage: obstacle in the middle lane at z=30. */
function oneStage(kind: KindId, opts: Partial<StageDef> = {}): StageDef {
  const chunk: Chunk = { id: 'x', length: 10, obstacles: [{ kind, lane: 0, z: 0 }], coins: [] };
  return { id: 't', name: 'Test', setting: 'outdoor', sizeLabel: '', length: 100, baseSpeed: 12, chunks: [chunk], runway: 30, gap: [500, 500], ...opts };
}

function runUntil(sim: RunnerSim, d: number, onStep?: (sim: RunnerSim) => ActionFrame): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < 5000 && sim.d < d && sim.phase !== 'failed'; i++) {
    sim.step(DT, onStep ? onStep(sim) : frame());
    events.push(...sim.drainEvents());
  }
  return events;
}

function start(stage: StageDef) {
  const sim = new RunnerSim({ stages: [stage] });
  for (let t = 0; t < TUNE.countdown + DT; t += DT) sim.step(DT, frame());
  sim.drainEvents();
  expect(sim.phase).toBe('running');
  return sim;
}

/** Fires `action` once when the runner reaches distance `at`. */
function actAt(at: number, action: GameAction, held = false) {
  let done = false;
  return (s: RunnerSim) => {
    if (!done && s.d >= at) {
      done = true;
      return frame([action], held);
    }
    return frame([], held && done);
  };
}

describe('RunnerSim', () => {
  test('running into a low obstacle is a hit; jumping it is a clear', () => {
    let sim = start(oneStage('boxes'));
    let ev = runUntil(sim, 40);
    expect(ev.some((e) => e.type === 'hit')).toBe(true);
    expect(sim.hearts).toBe(TUNE.hearts - 1);
    expect(sim.combo).toBe(0);

    sim = start(oneStage('boxes'));
    ev = runUntil(sim, 40, actAt(26, 'jump'));
    expect(ev.some((e) => e.type === 'hit')).toBe(false);
    expect(ev.some((e) => e.type === 'clear')).toBe(true);
    expect(sim.combo).toBe(1);
  });

  test('crouching passes under a high obstacle; standing does not', () => {
    let sim = start(oneStage('popup'));
    expect(runUntil(sim, 40).some((e) => e.type === 'hit')).toBe(true);
    sim = start(oneStage('popup'));
    expect(runUntil(sim, 40, actAt(27, 'crouch')).some((e) => e.type === 'hit')).toBe(false);
  });

  test('stepping aside avoids a block; staying is a hit', () => {
    let sim = start(oneStage('mug'));
    expect(runUntil(sim, 40).some((e) => e.type === 'hit')).toBe(true);
    sim = start(oneStage('mug'));
    expect(runUntil(sim, 40, actAt(20, 'laneLeft')).some((e) => e.type === 'hit')).toBe(false);
    expect(sim.lane).toBe(-1);
  });

  test('jumping onto the van rides the roof for a bonus', () => {
    const sim = start(oneStage('van'));
    const ev = runUntil(sim, 40, actAt(25, 'jump'));
    expect(ev.some((e) => e.type === 'hit')).toBe(false);
    const bonus = ev.find((e) => e.type === 'bonus');
    expect(bonus && 'label' in bonus && bonus.label).toBe(KINDS.van.bonusLabel);
  });

  test('three hits fail the stage; retry restores hearts and score', () => {
    const chunk: Chunk = { id: 'w', length: 10, obstacles: [{ kind: 'mug', lane: 0, z: 0 }], coins: [] };
    const sim = start(oneStage('mug', { chunks: [chunk], gap: [10, 10], length: 300 }));
    runUntil(sim, 300);
    expect(sim.phase).toBe('failed');
    sim.retryStage();
    expect(sim.hearts).toBe(TUNE.hearts);
    expect(sim.phase).toBe('countdown');
    expect(sim.d).toBe(0);
  });

  test('coins fill the boost; boost smashes obstacles instead of hitting', () => {
    const sim = start(oneStage('mug'));
    sim.boost = 1;
    const ev = runUntil(sim, 40, actAt(10, 'boost'));
    expect(ev.some((e) => e.type === 'boostStart')).toBe(true);
    expect(ev.some((e) => e.type === 'smash')).toBe(true);
    expect(ev.some((e) => e.type === 'hit')).toBe(false);
  });

  test('coins are collected and raise combo and boost', () => {
    const stage = oneStage('boxes');
    stage.chunks = [{ id: 'c', length: 10, obstacles: [], coins: [{ lane: 0, z: 0 }, { lane: 0, z: 2 }, { lane: 1, z: 4 }] }];
    const sim = start(stage);
    runUntil(sim, 40);
    expect(sim.coins).toBe(2);
    expect(sim.combo).toBe(2);
    expect(sim.boost).toBeCloseTo(2 * TUNE.coinBoost);
  });

  test('effort speeds the runner up, capped', () => {
    const sim = start(oneStage('boxes', { chunks: [{ id: 'e', length: 1, obstacles: [], coins: [] }] }));
    for (let i = 0; i < 120; i++) sim.step(DT, frame([], false, 1));
    expect(sim.speed).toBeGreaterThan(12 * 1.2);
    expect(sim.speed).toBeLessThanOrEqual(12 * (1 + TUNE.effortSpeed) + 1e-6);
  });

  test('an outdoor stage ends in the beam, then the next stage starts', () => {
    const a = oneStage('boxes', { length: 60, chunks: [{ id: 'e', length: 1, obstacles: [], coins: [] }] });
    const b = { ...a, id: 'b', setting: 'indoor' as const };
    const sim = new RunnerSim({ stages: [a, b] });
    const ev: GameEvent[] = [];
    for (let i = 0; i < 60 * 15 && sim.stageIndex === 0; i++) {
      sim.step(DT, frame());
      ev.push(...sim.drainEvents());
    }
    expect(ev.some((e) => e.type === 'beam')).toBe(true);
    expect(sim.stageIndex).toBe(1);
    expect(sim.phase).toBe('running');
  });
});

describe('content', () => {
  test.each(STAGES.map((s) => [s.id, s] as const))('%s: every chunk leaves a way through each obstacle row', (_id, stage) => {
    for (const c of stage.chunks) {
      const rows = new Map<number, KindId[]>();
      for (const o of c.obstacles) rows.set(o.z, [...(rows.get(o.z) ?? []), o.kind]);
      for (const kinds of rows.values()) {
        // A full row of tall blocks would be unpassable.
        const blocked = kinds.map(kindOf).filter((k) => k.type === 'block' && !k.ride && (k.top ?? 0) > 1.6);
        expect(blocked.length).toBeLessThan(3);
      }
    }
  });

  test('tracks are deterministic per seed and stay inside the stage', () => {
    const a = buildTrack(STAGES[0], 7);
    const b = buildTrack(STAGES[0], 7);
    expect(a.chunkIds).toEqual(b.chunkIds);
    expect(a.obstacles.length).toBeGreaterThan(15);
    expect(Math.max(...a.obstacles.map((o) => o.z + o.def.len))).toBeLessThan(STAGES[0].length - 40);
  });
});
