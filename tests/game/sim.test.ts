import { describe, expect, test } from 'vitest';
import type { ActionFrame, GameAction } from '../../src/input/actions';
import { BillsBoss, FridgeBoss, JumboBoss, SalesmanBoss, TvBoss } from '../../src/game/boss';
import { KINDS, LANE_W, STAGES, beatLen, buildTrack, kindOf, type KindId, type Lane, type Section, type SectionBuilder, type StageDef } from '../../src/game/content';
import { RunnerSim, TUNE, type GameEvent } from '../../src/game/sim';

const DT = 1 / 60;

function frame(actions: GameAction[] = [], crouchHeld = false, effort = 0): ActionFrame {
  return { events: actions.map((action) => ({ action, t: 0, source: 'test' })), crouchHeld, effort, lane: null, tracked: true };
}

/** One-section stage: `kind` in the middle lane at z = 30 (runway 30, beat 0). */
function oneStage(kind: KindId | null, opts: Partial<StageDef> & { from?: Lane; build?: Section['build'] } = {}): StageDef {
  const section: Section = {
    id: 'x',
    beats: 12,
    build: opts.build ?? ((s) => kind && s.ob(kind, 0, 0, { from: opts.from })),
  };
  return {
    id: 't', name: 'Test', setting: 'outdoor', sizeLabel: '', baseSpeed: 12, bpm: 120, runway: 30,
    sections: [section], boss: null, bossBeats: 0, specialName: 'Lost parcel', specialKind: 'parcel', ...opts,
  };
}

function runUntil(sim: RunnerSim, d: number, onStep?: (sim: RunnerSim) => ActionFrame): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < 8000 && sim.d < d && sim.phase === 'running'; i++) {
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
function actAt(at: number, action: GameAction) {
  let done = false;
  return (s: RunnerSim) => {
    if (!done && s.d >= at) {
      done = true;
      return frame([action]);
    }
    return frame();
  };
}

const has = (ev: GameEvent[], type: GameEvent['type']) => ev.some((e) => e.type === type);

describe('RunnerSim', () => {
  test('running into a low obstacle is a hit; jumping it is a clear', () => {
    let sim = start(oneStage('boxes'));
    let ev = runUntil(sim, 40);
    expect(has(ev, 'hit')).toBe(true);
    expect(sim.chase).toBeGreaterThan(0.8);
    expect(sim.stumbles).toBe(1);

    sim = start(oneStage('boxes'));
    ev = runUntil(sim, 40, actAt(26, 'jump'));
    expect(has(ev, 'hit')).toBe(false);
    expect(has(ev, 'clear')).toBe(true);
    expect(sim.combo).toBe(1);
  });

  test('crouching passes under a high obstacle; a late duck is a close call', () => {
    let sim = start(oneStage('popup'));
    expect(has(runUntil(sim, 40), 'hit')).toBe(true);
    sim = start(oneStage('popup'));
    expect(has(runUntil(sim, 40, actAt(26, 'crouch')), 'hit')).toBe(false);
    sim = start(oneStage('popup'));
    const ev = runUntil(sim, 40, actAt(29.4, 'crouch'));
    expect(has(ev, 'hit')).toBe(false);
    expect(has(ev, 'close')).toBe(true);
  });

  test('stepping aside avoids a block; stepping out at the last moment is a close call', () => {
    let sim = start(oneStage('mug'));
    expect(has(runUntil(sim, 40), 'hit')).toBe(true);
    sim = start(oneStage('mug'));
    expect(has(runUntil(sim, 40, actAt(20, 'laneLeft')), 'hit')).toBe(false);
    expect(sim.lane).toBe(-1);
    sim = start(oneStage('mug'));
    const ev = runUntil(sim, 40, actAt(28.7, 'laneLeft'));
    expect(has(ev, 'hit')).toBe(false);
    expect(has(ev, 'close')).toBe(true);
  });

  test('jumping onto the van rides the roof for a bonus (no slow-mo: speed stays steady)', () => {
    const sim = start(oneStage('van'));
    const ev = runUntil(sim, 45, actAt(25, 'jump'));
    expect(has(ev, 'hit')).toBe(false);
    const bonus = ev.find((e) => e.type === 'bonus');
    expect(bonus && 'label' in bonus && bonus.label).toBe(KINDS.van.bonusLabel);
    expect(has(ev, 'slowmo')).toBe(false);
  });

  test('jumping onto a phone zombie stomps it and bounces', () => {
    const sim = start(oneStage('zombie'));
    let maxY = 0;
    const ev = runUntil(sim, 45, (s) => {
      maxY = Math.max(maxY, s.y);
      return actAt(25.5, 'jump')(s);
    });
    expect(has(ev, 'hit')).toBe(false);
    expect(has(ev, 'stomp')).toBe(true);
    expect(maxY).toBeGreaterThan(2.3);
  });

  test('zombies drift in from their lane and are in place well before you arrive', () => {
    const sim = start(oneStage('zombie', { from: -1 }));
    const z = sim.track.obstacles[0];
    runUntil(sim, z.z - 30);
    expect(z.x).toBeLessThan(-1);
    runUntil(sim, z.z - 12 * 1.5);
    expect(z.x).toBeCloseTo(0, 1);
  });

  test('arms up (the boost action) declines the evangelist', () => {
    const sim = start(oneStage('evangelist'));
    const ev = runUntil(sim, 45, actAt(16, 'boost'));
    expect(has(ev, 'pose')).toBe(true);
    expect(has(ev, 'hit')).toBe(false);
    expect(has(ev, 'boostStart')).toBe(false);
  });

  test('no lives: a second stumble while the chaser is on you = caught, then you keep running', () => {
    // Mugs 2 beats (1 s) apart: stumble, then caught.
    const stage = oneStage(null, { build: (s) => [0, 2].forEach((b) => s.ob('mug', 0, b)) });
    const sim = start(stage);
    sim.score = 10000;
    const ev = runUntil(sim, 55);
    expect(has(ev, 'hit')).toBe(true);
    expect(has(ev, 'caught')).toBe(true);
    expect(sim.timesCaught).toBe(1);
    expect(sim.combo).toBe(0);
    expect(sim.score).toBeLessThan(10000);
    // Released: running again, chaser gone, no game over.
    runUntil(sim, 90);
    expect(has(runUntil(sim, 91), 'caught')).toBe(false);
    expect(sim.phase).toBe('running');
    expect(sim.caughtT).toBe(0);
    expect(sim.chase).toBe(0);
  });

  test('clean running lets the chaser fall back; a later stumble is just a stumble', () => {
    // Mugs 20 beats (10 s) apart: two stumbles, never caught.
    const stage = oneStage(null, { build: (s: SectionBuilder) => [0, 20].forEach((b) => s.ob('mug', 0, b)) });
    stage.sections[0].beats = 40;
    const sim = start(stage);
    const ev = runUntil(sim, 30 + 6 * 22);
    expect(ev.filter((e) => e.type === 'hit').length).toBe(2);
    expect(has(ev, 'caught')).toBe(false);
    expect(has(ev, 'chaserGone')).toBe(true);
  });

  test('a full boost meter smashes obstacles instead of hitting', () => {
    const sim = start(oneStage('mug'));
    sim.boost = 1;
    const ev = runUntil(sim, 40, actAt(10, 'boost'));
    expect(has(ev, 'boostStart')).toBe(true);
    expect(has(ev, 'smash')).toBe(true);
    expect(has(ev, 'hit')).toBe(false);
  });

  test('coins and specials are collected', () => {
    const stage = oneStage(null, {
      build: (s) => {
        s.coins(0, 0, 2);
        s.coins(1, 2, 1);
        s.special(0, 3, 0.4);
      },
    });
    const sim = start(stage);
    const ev = runUntil(sim, 60);
    expect(sim.coins).toBe(2);
    expect(sim.specials).toBe(1);
    expect(has(ev, 'special')).toBe(true);
  });

  test('effort speeds the runner up, capped', () => {
    const sim = start(oneStage(null));
    for (let i = 0; i < 120; i++) sim.step(DT, frame([], false, 1));
    expect(sim.speed).toBeGreaterThan(12 * 1.2);
    expect(sim.speed).toBeLessThanOrEqual(12 * (1 + TUNE.effortSpeed) + 1e-6);
  });

  test('running speed never dips except on a stumble (effort fading, warm-up ending, boost aside)', () => {
    const stage = oneStage(null, { build: (s) => s.coins(0, 0, 20) });
    stage.sections = [{ ...stage.sections[0], pace: 0.6 }, { id: 'y', beats: 20, build: () => {} }];
    const sim = start(stage);
    let last = 0;
    let dips = 0;
    for (let i = 0; i < 60 * 12; i++) {
      // Effort comes and goes (a keyboard player tapping in bursts).
      sim.step(DT, frame([], false, i % 180 < 60 ? 1 : 0));
      if (sim.speed < last - 1e-6 && sim.stumbleT <= 0 && !sim.boosting) dips++;
      last = sim.speed;
    }
    expect(dips).toBe(0);
  });

  test('the pace builds over the session and caps at minute 10', () => {
    const sim = start(oneStage(null));
    expect(sim.paceMult).toBeCloseTo(1, 1);
    sim.runTime = 6 * 60;
    expect(sim.paceMult).toBeCloseTo(1.12, 2);
    sim.runTime = 20 * 60;
    expect(sim.paceMult).toBeCloseTo(1 + TUNE.paceCap, 5);
  });

  test('an outdoor stage ends in the beam, then the next stage starts', () => {
    const a = oneStage(null);
    const b = { ...a, id: 'b', setting: 'indoor' as const };
    const sim = new RunnerSim({ stages: [a, b] });
    const ev: GameEvent[] = [];
    for (let i = 0; i < 60 * 30 && sim.stageIndex === 0; i++) {
      sim.step(DT, frame());
      ev.push(...sim.drainEvents());
    }
    expect(has(ev, 'beam')).toBe(true);
    expect(sim.stageIndex).toBe(1);
    expect(sim.phase).toBe('running');
  });
});

describe('things that come at you', () => {
  test.each([0, 1])('an oncoming car meets you on its beat whatever your effort (%s), with a warning ~1.7 s ahead', (effort) => {
    const sim = start(oneStage(null, { build: (s) => s.mover('car', 1, 8, -10) }));
    const meet = 30 + 8 * 6;
    let warnedAt = -1;
    let met = -1;
    for (let i = 0; i < 60 * 20 && met < 0; i++) {
      sim.step(DT, frame([], false, effort));
      for (const e of sim.drainEvents()) if (e.type === 'incoming') warnedAt = sim.time;
      const car = sim.dyn.find((o) => o.kind === 'car');
      if (car && car.z <= sim.d + 0.3) met = sim.d;
    }
    expect(Math.abs(met - meet)).toBeLessThan(2.5);
    expect(warnedAt).toBeGreaterThan(0);
  });

  test('stay in its lane and it hits you; step aside and it passes', () => {
    let sim = start(oneStage(null, { build: (s) => s.mover('van', 0, 8, -9) }));
    expect(has(runUntil(sim, 30 + 8 * 6 + 10), 'hit')).toBe(true);
    sim = start(oneStage(null, { build: (s) => s.mover('van', 0, 8, -9) }));
    expect(has(runUntil(sim, 30 + 8 * 6 + 10, actAt(30 + 8 * 6 - 15, 'laneLeft')), 'hit')).toBe(false);
  });

  test('hop onto an oncoming car and run over its roof', () => {
    const sim = start(oneStage(null, { build: (s) => s.mover('car', 0, 8, -6) }));
    const meet = 30 + 8 * 6;
    let rode = false;
    const ev = runUntil(sim, meet + 10, (s) => {
      if (s.support?.kind === 'car') rode = true;
      const car = s.dyn.find((o) => o.kind === 'car');
      return car && s.grounded && car.z - s.d < (s.speed - car.vz) * 0.3 && car.z > s.d ? frame(['jump']) : frame();
    });
    expect(has(ev, 'hit')).toBe(false);
    expect(rode).toBe(true);
  });
});

describe('the high road', () => {
  test('jump onto a traffic jam and run along the roofs for a long way', () => {
    const sim = start(oneStage(null, { build: (s) => s.convoy(0, 2, ['car', 0.3, 'car', 0.3, 'car', 0.3, 'car', 0.3, 'car', 0.3, 'car'], 4) }));
    let onRoof = 0;
    let jumped = false;
    const ev = runUntil(sim, 30 + 2 * 6 + 60, (s) => {
      if (s.support?.kind === 'car') onRoof += DT;
      const rear = s.dyn.filter((o) => o.kind === 'car').sort((a, c) => a.z - c.z)[0];
      if (!jumped && rear && s.grounded && rear.z - s.d < 2.6 && rear.z > s.d) {
        jumped = true;
        return frame(['jump']);
      }
      return frame();
    });
    expect(has(ev, 'hit')).toBe(false);
    expect(onRoof).toBeGreaterThan(2.5);
    expect(sim.coins).toBeGreaterThan(5);
  });

  test('a trampoline launches you onto the carport roofs', () => {
    const sim = start(oneStage(null, { build: (s) => { s.ob('trampoline', 0, 1); s.chain(0, 2.2, ['carport']); } }));
    let maxY = 0;
    runUntil(sim, 30 + 6 + 2.4 + 8, (s) => {
      maxY = Math.max(maxY, s.y);
      return frame();
    });
    expect(maxY).toBeGreaterThan(3.2);
    expect(sim.groundH).toBeCloseTo(2.9, 1);
  });
});

describe('power-ups', () => {
  const withPower = (kind: import('../../src/game/content').PowerKind, more: (s: SectionBuilder) => void = () => {}) =>
    start(oneStage(null, { build: (s) => { s.power(0, 0, kind); more(s); } }));

  test('the Big Umbrella turns a fall into a glide', () => {
    const sim = withPower('umbrella');
    runUntil(sim, 32);
    expect(sim.power).toBe('umbrella');
    sim.y = 3;
    sim.grounded = false;
    sim.vy = 0;
    for (let i = 0; i < 30; i++) sim.step(DT, frame());
    expect(sim.vy).toBeGreaterThanOrEqual(-2.3);
    expect(sim.y).toBeGreaterThan(1.8);
  });

  test('the cart ride smashes low stuff instead of stumbling', () => {
    const sim = withPower('cart', (s) => s.ob('boxes', 0, 3));
    const ev = runUntil(sim, 60);
    expect(has(ev, 'smash')).toBe(true);
    expect(has(ev, 'hit')).toBe(false);
  });

  test('the agent suit: the chaser cannot catch you, and points double', () => {
    const sim = withPower('suit', (s) => [2, 4].forEach((b) => s.ob('mug', 0, b)));
    const ev = runUntil(sim, 70);
    expect(sim.power).toBe('suit');
    expect(has(ev, 'caught')).toBe(false);
  });

  test('the paper airplane flies over the floor clutter', () => {
    const sim = withPower('plane', (s) => [2, 3, 4].forEach((b) => s.ob('cable', 0, b)));
    const ev = runUntil(sim, 58);
    expect(has(ev, 'hit')).toBe(false);
    expect(sim.y).toBeGreaterThan(2.5);
  });

  test('the coupon magnet pulls coins in from the other lanes', () => {
    const sim = withPower('magnet', (s) => { s.coins(-1, 2, 6); s.coins(1, 2, 6); });
    runUntil(sim, 60);
    expect(sim.coins).toBeGreaterThanOrEqual(10);
  });

  test('the dealer hands out power-ups in an endless run', async () => {
    const { dealPlace } = await import('../../src/game/dealer');
    const n = [0, 1, 2, 3, 4, 5].reduce((a, i) => a + buildTrack(dealPlace(i, 9)).powers.length, 0);
    expect(n).toBeGreaterThan(3);
  });
});

describe('platforms', () => {
  test('run up a ramp onto the van, jump to the bus top deck', () => {
    const sim = start(oneStage(null, { build: (s) => s.chain(0, 0, ['ramp', 'van', 1.5, 'bus']) }));
    let maxY = 0;
    const ev = runUntil(sim, 30 + 7 + 6.5 + 1.5 + 6, (s) => {
      maxY = Math.max(maxY, s.y);
      return actAt(30 + 7 + 3.5, 'jump')(s);
    });
    expect(has(ev, 'hit')).toBe(false);
    expect(sim.groundH).toBeCloseTo(2.9, 1);
    expect(ev.some((e) => e.type === 'bonus' && e.label === 'TOP DECK')).toBe(true);
  });

  test('run under a carport roof, or climb the stairs and run along it', () => {
    let sim = start(oneStage(null, { build: (s) => s.chain(0, 0, ['carport']) }));
    expect(has(runUntil(sim, 45), 'hit')).toBe(false);
    expect(sim.y).toBe(0);
    sim = start(oneStage(null, { build: (s) => s.chain(0, 0, ['stairs', 'carport']) }));
    runUntil(sim, 30 + 6 + 4);
    expect(sim.groundH).toBeCloseTo(2.9, 1);
  });

  test('jump onto a fence and grind it', () => {
    const sim = start(oneStage(null, { build: (s) => s.chain(0, 0, ['fence']) }));
    const ev = runUntil(sim, 50, actAt(28, 'jump'));
    expect(has(ev, 'hit')).toBe(false);
    expect(has(ev, 'grindStart')).toBe(true);
    expect(ev.some((e) => e.type === 'bonus' && e.label.startsWith('GRIND'))).toBe(true);
  });

  test('a rooftop AC unit only matters on the roof', () => {
    const sim = start(oneStage(null, { build: (s) => s.ob('ac', 0, 0, { y: 2.9 }) }));
    expect(has(runUntil(sim, 40), 'hit')).toBe(false);
  });
});

describe('bosses', () => {
  test('the salesman: three clipboard stomps win', () => {
    const sim = start(oneStage(null, { boss: 'salesman', bossBeats: 120 }));
    runUntil(sim, sim.track.bossStart + 1);
    const boss = sim.boss as SalesmanBoss;
    expect(boss).toBeInstanceOf(SalesmanBoss);
    // Bot: stay in the cart's lane during the pitch; jump the moment the JUMP cue shows
    // (a normal jump, no timing skill: the cart eases under it).
    const ev = runUntil(sim, sim.track.length, (s) => {
      const acts: GameAction[] = [];
      if (boss.state === 'pitch' || boss.state === 'slow') {
        if (boss.lane < s.lane) acts.push('laneLeft');
        if (boss.lane > s.lane) acts.push('laneRight');
        if (boss.prompt?.action === 'jump' && s.grounded) acts.push('jump');
      } else {
        // Dodge brochures: stay out of the cart's lane.
        if (boss.lane === s.lane) acts.push(s.lane < 1 ? 'laneRight' : 'laneLeft');
        const b = s.dyn.find((o) => o.lane === s.lane && o.z - s.d < 4 && o.z > s.d);
        if (b && s.grounded) acts.push('jump');
      }
      return frame(acts);
    });
    expect(boss.won).toBe(true);
    expect(ev.filter((e) => e.type === 'bossHit').length).toBe(3);
  });

  const lanesTo = (s: RunnerSim, lane: number): GameAction[] => (lane < s.lane ? ['laneLeft'] : lane > s.lane ? ['laneRight'] : []);

  test('the Smart TV: climb the book stair and land on it (the high route is the only way)', () => {
    const sim = start(oneStage(null, { boss: 'tv', bossBeats: 220, setting: 'indoor' }));
    runUntil(sim, sim.track.bossStart + 1);
    const b = sim.boss as TvBoss;
    expect(b).toBeInstanceOf(TvBoss);
    let cool = 0;
    runUntil(sim, sim.track.length, (s) => {
      if (cool-- > 0) return frame();
      if (b.state !== 'steps') {
        // Hop the whipped cables.
        const c = s.dyn.find((o) => o.kind === 'cable' && o.lane === s.lane && o.z > s.d && o.z - s.d < s.speed * 0.24);
        return c && s.grounded ? ((cool = 6), frame(['jump'])) : frame();
      }
      const mv = lanesTo(s, b.lane);
      if (mv.length) return (cool = 8), frame(mv);
      // Jump each step as you reach it, and off the end of the footstool.
      const step = s.dyn.find((o) => o.def.ride && o.lane === b.lane && o.z > s.d && o.z - s.d < s.speed * 0.2 && o.base + (o.def.top ?? 0) > s.y + 0.3);
      const end = s.support?.kind === 'footstool' && s.support.z + s.support.len - s.d < s.speed * 0.15;
      return (step || end) && s.grounded ? ((cool = 6), frame(['jump'])) : frame();
    });
    expect(b.won).toBe(true);
  });

  test('the Jumbotron: dodge its charges, run up onto its truck, pull the plug', () => {
    const sim = start(oneStage(null, { boss: 'jumbotron', bossBeats: 220 }));
    runUntil(sim, sim.track.bossStart + 1);
    const b = sim.boss as JumboBoss;
    expect(b).toBeInstanceOf(JumboBoss);
    let cool = 0;
    runUntil(sim, sim.track.length, (s) => {
      if (cool-- > 0) return frame();
      if (b.state === 'park') {
        if (s.support === b.truck) return (cool = 10), frame(['boost']);
        return frame(b.truck ? lanesTo(s, b.truck.lane) : []);
      }
      const t = s.dyn.find((o) => o.kind === 'jumbotruck' && o.vz < 0 && o.lane === s.lane && o.z > s.d && o.z - s.d < 40);
      if (t) return (cool = 8), frame([s.lane < 1 ? 'laneRight' : 'laneLeft']);
      return frame();
    });
    expect(b.won).toBe(true);
  });

  test('the Fridge: get in the door lane and slam it; ice slides you two lanes', () => {
    const sim = start(oneStage(null, { boss: 'fridge', bossBeats: 220, setting: 'indoor' }));
    runUntil(sim, sim.track.bossStart + 1);
    const b = sim.boss as FridgeBoss;
    expect(b).toBeInstanceOf(FridgeBoss);
    // Ice: a lane change from the iced lane goes two lanes.
    sim.icedLane = 1;
    sim.lane = 1;
    sim.step(DT, frame(['laneLeft']));
    expect(sim.lane).toBe(-1);
    sim.icedLane = null;
    let cool = 0;
    runUntil(sim, sim.track.length, (s) => {
      if (cool-- > 0) return frame();
      if (b.state === 'warn' || b.state === 'open') {
        const mv = lanesTo(s, b.doorLane);
        if (mv.length) return (cool = 8), frame(mv);
        if (b.state === 'open') return (cool = 10), frame(['boost']);
      }
      const cube = s.dyn.find((o) => o.kind === 'icecube' && o.lane === s.lane && o.z > s.d && (o.z - s.d) / (s.speed - o.vz) < 0.24);
      return cube && s.grounded ? ((cool = 6), frame(['jump'])) : frame();
    });
    expect(b.won).toBe(true);
  });

  test('the Bills: a reverse chase; slide through envelope piles to pay them off', () => {
    const sim = start(oneStage(null, { boss: 'bills', bossBeats: 220 }));
    runUntil(sim, sim.track.bossStart + 1);
    const b = sim.boss as BillsBoss;
    expect(b).toBeInstanceOf(BillsBoss);
    runUntil(sim, sim.track.length, (s) => {
      const pile = s.dyn.find((o) => o.kind === 'envpile' && !o.smashed && o.lane === s.lane && o.z > s.d && o.z - s.d < 3);
      return frame(pile && !s.crouching ? ['crouch'] : [], false, 0.7);
    });
    expect(b.won).toBe(true);
    expect(sim.timesCaught).toBe(0);
  });

  test('the Bills catch you if you just stand about (no effort, no slides)', () => {
    const sim = start(oneStage(null, { boss: 'bills', bossBeats: 220 }));
    runUntil(sim, sim.track.bossStart + 1);
    const ev = runUntil(sim, sim.track.length);
    expect(ev.some((e) => e.type === 'caught')).toBe(true);
  });
});

describe('content', () => {
  test.each(STAGES.map((s) => [s.id, s] as const))('%s: no row of three walls, three specials, obstacles on the beat', (_id, stage) => {
    const track = buildTrack(stage);
    const rows = new Map<number, KindId[]>();
    for (const o of track.obstacles) rows.set(Math.round(o.z * 10), [...(rows.get(Math.round(o.z * 10)) ?? []), o.kind]);
    for (const kinds of rows.values()) {
      const walls = kinds.map(kindOf).filter((k) => k.type === 'block' && !k.ride && !k.ramp && !k.pose && (k.top ?? 0) > 1.6);
      expect(walls.length).toBeLessThan(3);
    }
    expect(track.specials.length).toBeGreaterThanOrEqual(3);
    const bl = beatLen(stage);
    const hazards = track.obstacles.filter((o) => !o.def.ride && !o.def.ramp && !o.def.roof && o.base === 0);
    const onGrid = hazards.filter((o) => {
      const b = (o.z - stage.runway) / bl;
      return Math.abs(b * 2 - Math.round(b * 2)) < 1e-6;
    });
    expect(onGrid.length / hazards.length).toBeGreaterThan(0.9);
    expect(track.bossStart).toBeLessThan(track.length);
  });

  test('specials are within reach of the floor or a platform under them', () => {
    for (const s of STAGES) {
      const t = buildTrack(s);
      for (const sp of t.specials) {
        const under = t.obstacles.filter((o) => o.lane === sp.lane && (o.def.ride || o.def.ramp || o.def.stomp) && sp.z >= o.z - 3 && sp.z <= o.z + o.len + 5);
        // A convoy in that lane counts: you ride it toward the find.
        under.push(...t.movers.filter((o) => o.lane === sp.lane && o.def.ride && o.vz > 0 && o.meet! <= sp.z && sp.z - o.meet! < 80));
        const floor = Math.max(0, ...under.map((o) => o.base + (o.def.top ?? 0)));
        // Reachable with a jump from that surface (peak ≈ 1.9 m; the coin can touch your head).
        expect(sp.y - floor).toBeLessThan(2.2);
      }
    }
    expect(LANE_W).toBeGreaterThan(2);
  });

  test('every stage has routes at all three heights', () => {
    for (const s of STAGES) {
      const tops = new Set(buildTrack(s).obstacles.filter((o) => o.def.ride || o.def.ramp).map((o) => Math.round((o.base + (o.def.top ?? 0)) * 2) / 2));
      expect([...tops].some((h) => h >= 1 && h < 2)).toBe(true);
      expect([...tops].some((h) => h >= 2.5)).toBe(true);
    }
  });
});
