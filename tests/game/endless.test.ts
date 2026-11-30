import { describe, expect, test } from 'vitest';
import type { ActionFrame, GameAction } from '../../src/input/actions';
import { SalesmanBoss } from '../../src/game/boss';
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

function bot(s: RunnerSim, mem: { cool: number }): ActionFrame {
  if (s.phase !== 'running' || mem.cool-- > 0) return frame();
  const act = (a: GameAction, cool = 6) => {
    mem.cool = cool;
    return frame([a]);
  };
  const b = s.boss;
  if (b && !b.done) {
    if (b.prompt?.action === 'arms') return act('boost', 10);
    if (b instanceof SalesmanBoss && (b.state === 'pitch' || b.state === 'slow')) {
      if (b.lane !== s.lane) return act(b.lane < s.lane ? 'laneLeft' : 'laneRight', 8);
      if (b.prompt?.action === 'jump' && s.grounded) return act('jump');
      return frame();
    }
    if (b instanceof SalesmanBoss && b.lane === s.lane) return act(s.lane < 1 ? 'laneRight' : 'laneLeft', 8);
  }
  const live = s.track.obstacles
    .filter((o) => o.z - s.d < 40 && o.z + o.len > s.d - 1)
    .concat(s.dyn)
    .filter((o) => !o.hit && !o.smashed && !o.posed && !o.def.ramp && !o.def.roof);
  if (live.some((o) => o.def.pose && o.z - s.d < 15 && o.z - s.d > 2)) return act('boost');
  const tta = (o: (typeof live)[number]) => (o.z - s.d) / Math.max(1, s.speed - o.vz);
  const inMyWay = (lane: number, horizon: number) =>
    live.filter((o) => Math.abs(o.x - lane * 2.1) < 1 && o.z + o.len > s.d - 0.3 && tta(o) < horizon && s.y + 1.8 > o.base && s.y < o.base + (o.def.top ?? 3) + 0.5);
  const ahead = inMyWay(s.lane, 2.2).sort((a, c) => a.z - c.z)[0];
  if (!ahead) return frame();
  const t = ahead.def.type;
  const wall = t === 'block' && !ahead.def.stomp && !(ahead.def.ride && (ahead.def.top ?? 0) < 1.6 && ahead.vz <= 0);
  if (wall && tta(ahead) < 1.3) {
    const opts = [s.lane - 1, s.lane + 1].filter((l) => l >= -1 && l <= 1 && !inMyWay(l, 1.6).some((o) => o.def.type === 'block'));
    if (opts.length) return act(opts[0] < s.lane ? 'laneLeft' : 'laneRight', 8);
  }
  if (!wall && t !== 'high' && tta(ahead) < 0.24 && tta(ahead) > 0 && s.grounded) return act('jump');
  if (t === 'high' && tta(ahead) < 0.25 && !s.crouching) return act('crouch');
  return frame();
}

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
    const mem = { cool: 0 };
    const ev: GameEvent[] = [];
    let overs = 0;
    for (let t = 0; t < 15 * 60; t += DT) {
      if (sim.phase === 'over') {
        overs++;
        const before = sim.score;
        sim.keepGoing();
        expect(sim.score).toBeLessThan(before + 1);
      }
      sim.step(DT, bot(sim, mem));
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
