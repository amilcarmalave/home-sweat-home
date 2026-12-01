import { describe, expect, test } from 'vitest';
import type { ActionFrame, ArmPose, GameAction } from '../../src/input/actions';
import { lavaLanes, type Lane, type StageDef } from '../../src/game/content';
import { SalesmanBoss, TvBoss } from '../../src/game/boss';
import { STORY } from '../../src/game/story';
import { RunnerSim, TUNE, type GameEvent } from '../../src/game/sim';
import { makeBot } from '../helpers/runnerBot';

const frame = (effort = 0, actions: GameAction[] = [], lane: Lane | null = null, arms: ArmPose | null = null): ActionFrame => ({
  events: actions.map((action) => ({ action, t: 0, source: 'test' })),
  crouchHeld: false,
  effort,
  lane,
  tracked: true,
  arms,
});

/** One story section (no boss), running from the start. */
function simAt(sectionId: string, chapter = 0): RunnerSim {
  const ch = STORY[chapter];
  const sec = ch.sections.find((s) => s.id === sectionId)!;
  expect(sec, sectionId).toBeTruthy();
  const stage: StageDef = { ...ch, sections: [sec], boss: null };
  const sim = new RunnerSim({ stages: [stage, STORY[chapter + 1]] });
  for (let i = 0; i < 100 && sim.phase === 'countdown'; i++) sim.step(1 / 30, frame());
  return sim;
}

/** Runs until `until`, or the end of the first stage. */
function run(sim: RunnerSim, seconds: number, f: (s: RunnerSim) => ActionFrame, until?: (s: RunnerSim) => boolean): GameEvent[] {
  const ev: GameEvent[] = [];
  const stage = sim.stageIndex;
  for (let t = 0; t < seconds && !until?.(sim) && sim.stageIndex === stage; t += 1 / 30) {
    sim.step(1 / 30, f(sim));
    ev.push(...sim.drainEvents());
  }
  return ev;
}

const gates = (ev: GameEvent[]) => ev.filter((e) => e.type === 'gate') as Extract<GameEvent, { type: 'gate' }>[];
const nextGate = (s: RunnerSim) => s.gates.find((g) => !g.done && g.z > s.d - 0.1 && g.z - s.d < 6);

const s2 = (s: RunnerSim) => `${s.d.toFixed(0)} lane ${s.lane}`;

describe('new moves, all at full speed', () => {
  test('pose walls: strike the shape to go through; the wrong shape is a hit', () => {
    const good = simAt('topiary');
    const ev = run(good, 30, (s) => {
      const g = nextGate(s);
      return frame(0, [], null, g && g.pose !== 'crouch' ? g.pose : null);
    }, (s) => s.gates.every((g) => g.done));
    expect(gates(ev).map((e) => e.ok)).toEqual([true, true]);
    expect(ev.some((e) => e.type === 'hit')).toBe(false);

    const bad = simAt('topiary');
    const ev2 = run(bad, 30, () => frame(0, [], null, 'shield'), (s) => s.gates.every((g) => g.done));
    expect(gates(ev2)[0].ok).toBe(false);
    expect(ev2.some((e) => e.type === 'hit')).toBe(true);
  });

  test('the laser fence wants a gnome (crouch), a scarecrow (arms out) and a tree (arms up)', () => {
    const sim = simAt('watch-scan');
    const ev = run(sim, 30, (s) => {
      const g = nextGate(s);
      if (g?.pose === 'crouch') return s.crouching ? frame() : frame(0, ['crouch']);
      return frame(0, [], null, g ? (g.pose as ArmPose) : null);
    }, (s) => s.gates.every((g) => g.done));
    expect(gates(ev).map((e) => [e.pose, e.ok])).toEqual([['crouch', true], ['out', true], ['up', true]]);
  });

  test('you never slow down for a move: speed holds through walls, volleys, lava and floor moves', () => {
    for (const [id, ch] of [['topiary', 0], ['net-volley', 0], ['cardboard-daves', 0], ['block-party', 0], ['floor-is-lava', 1], ['blanket-fort', 1]] as const) {
      const sim = simAt(id, ch);
      const bot = makeBot(0);
      run(sim, 2, bot);
      const v0 = sim.speed;
      let min = 99;
      const ev = run(sim, 40, (s) => {
        min = Math.min(min, s.speed);
        return bot(s);
      }, (s) => s.phase !== 'running');
      expect(ev.filter((e) => e.type === 'hit').map((e) => `${(e as { label: string }).label} @${s2(sim)}`), id).toEqual([]);
      expect(min, id).toBeGreaterThanOrEqual(v0 * 0.98);
    }
  });

  test('shield blocks a net volley across all three lanes; without it you are hit', () => {
    const sim = simAt('net-volley');
    const ev = run(sim, 25, (s) => frame(0, [], null, s.dyn.some((o) => o.def.shield && o.z - s.d < 8) ? 'shield' : null));
    expect(ev.filter((e) => e.type === 'blocked').length).toBeGreaterThanOrEqual(3);
    expect(ev.some((e) => e.type === 'hit')).toBe(false);
    const sim2 = simAt('net-volley');
    expect(run(sim2, 25, () => frame()).some((e) => e.type === 'hit')).toBe(true);
  });

  test('punch the cardboard Grabbers flat; run into one unpunched and it is a hit', () => {
    const sim = simAt('cardboard-daves');
    const ev = run(sim, 25, (s) => {
      const o = s.track.obstacles.find((x) => x.kind === 'decoy' && !x.smashed && !x.hit && x.lane === s.lane && x.z - s.d < 2.5 && x.z > s.d);
      return o && s.time - s.lastPunchT > 0.2 ? frame(0, ['punch']) : frame();
    });
    expect(ev.filter((e) => e.type === 'punch' && e.hit).length).toBeGreaterThanOrEqual(3);
    expect(ev.some((e) => e.type === 'hit' && e.label === 'Cardboard Grabber')).toBe(false);
    const lazy = simAt('cardboard-daves');
    expect(run(lazy, 25, () => frame()).some((e) => e.type === 'hit' && e.label === 'Cardboard Grabber')).toBe(true);
  });

  test('copy the move: the gloves only go on once you punch', () => {
    const sim = simAt('agency-gloves');
    run(sim, 20, () => frame(), (s) => !!s.mimic);
    expect(sim.mimic?.need).toBe('punch');
    expect(sim.power).toBe(null);
    run(sim, 0.2, () => frame(0, ['punch']));
    expect(sim.power).toBe('gloves');
    // Ignore it and it's gone.
    const lazy = simAt('agency-gloves');
    const ev = run(lazy, 20, () => frame(), (s) => s.d > 200);
    expect(ev.some((e) => e.type === 'mimic' && e.step === 'missed')).toBe(true);
    expect(lazy.power).toBe(null);
  });

  test('chase: sprinting keeps the mower off you; jogging and it catches you', () => {
    const fast = simAt('mower-chase');
    const ev = run(fast, 40, (s) => frame(s.pursuit ? 1 : 0.3), (s) => s.d > s.track.moments[0].end + 5);
    expect(ev.some((e) => e.type === 'pursuit' && e.step === 'caught')).toBe(false);
    expect(ev.some((e) => e.type === 'pursuit' && e.step === 'escaped')).toBe(true);
    const slow = simAt('mower-chase');
    const ev2 = run(slow, 40, () => frame(0), (s) => s.d > s.track.moments[0].end + 5);
    expect(ev2.some((e) => e.type === 'pursuit' && e.step === 'caught')).toBe(true);
  });

  test('the floor is lava: the safe lane moves; stay on it and you are fine', () => {
    const sim = simAt('floor-is-lava', 1);
    const m = sim.track.moments.find((x) => x.kind === 'lava')!;
    const step = sim.track.beatLen * (m.rate ?? 2);
    const ev = run(sim, 30, (s) => {
      const i = Math.max(0, Math.floor((s.d - m.z) / step));
      const into = (s.d - m.z) / step - i;
      const want = m.lanes![Math.min(m.lanes!.length - 1, into > 0.8 ? i + 1 : i)];
      return frame(0, [], want);
    }, (s) => s.d > m.end + 2);
    expect(ev.some((e) => e.type === 'lava' && e.step === 'burn')).toBe(false);
    expect(ev.some((e) => e.type === 'lava' && e.step === 'end')).toBe(true);
    const lazy = simAt('floor-is-lava', 1);
    expect(run(lazy, 30, () => frame(), (s) => s.d > m.end + 2).some((e) => e.type === 'lava' && e.step === 'burn')).toBe(true);
    // Each step's safe lane differs from the last.
    const lanes = lavaLanes(40, 123);
    for (let i = 1; i < lanes.length; i++) expect(lanes[i]).not.toBe(lanes[i - 1]);
  });

  test('glide: arms out off the roof floats you down; drop off without it and you land hard', () => {
    const fly = simAt('roof-glide');
    let maxAir = 0;
    let air = 0;
    const ev = run(fly, 30, (s) => {
      air = s.grounded ? 0 : air + 1 / 30;
      maxAir = Math.max(maxAir, air);
      const roof = s.support?.kind === 'roofTop' && s.support.z + s.support.len - s.d < s.speed * 0.15;
      return frame(0, roof && s.grounded ? ['jump'] : [], null, !s.grounded && s.vy < 0 ? 'out' : null);
    }, (s) => s.d > 32 * s.track.beatLen + s.stage.runway);
    expect(ev.some((e) => e.type === 'glide' && e.on)).toBe(true);
    expect(ev.some((e) => e.type === 'hit' && e.label === 'Hard landing')).toBe(false);
    expect(maxAir).toBeGreaterThan(3);
    const drop = simAt('roof-glide');
    const ev2 = run(drop, 30, () => frame(), (s) => s.d > 32 * s.track.beatLen + s.stage.runway);
    expect(ev2.some((e) => e.type === 'hit' && e.label === 'Hard landing')).toBe(true);
  });

  test('floor moves: hit them on the beat for a streak', () => {
    const sim = simAt('block-party');
    const m = sim.track.moments.find((x) => x.kind === 'dance')!;
    const steps = m.steps!;
    const letter: Record<string, GameAction> = { L: 'laneLeft', R: 'laneRight', J: 'jump', C: 'crouch', P: 'punch' };
    const arm: Record<string, ArmPose> = { U: 'up', O: 'out', S: 'shield' };
    const ev = run(sim, 30, (s) => {
      const dn = s.dance;
      if (!dn) return frame();
      const mv = steps[dn.idx];
      const z = s.danceStepZ(m, dn.idx);
      if (!mv || mv === '.' || Math.abs(s.d - z) > 0.5) return frame();
      return letter[mv] ? frame(0, [letter[mv]]) : frame(0, [], null, arm[mv]);
    }, (s) => s.d > m.end + 2);
    const end = ev.find((e) => e.type === 'danceEnd') as Extract<GameEvent, { type: 'danceEnd' }>;
    expect(end.hits).toBe(end.total);
    expect(ev.some((e) => e.type === 'bonus' && e.label === 'FLAWLESS!')).toBe(true);
  });

  test('choice: the lane you are in answers, at full speed', () => {
    for (const [lane, pick] of [[-1, -1], [0, 0], [1, 1]] as const) {
      const sim = simAt('the-offer');
      const ev = run(sim, 30, () => frame(0, [], lane), (s) => 'offer' in s.choices);
      expect(sim.choices.offer).toBe(pick);
      expect(ev.find((e) => e.type === 'choice')).toMatchObject({ id: 'offer', pick });
      expect(STORY[0].chapter!.choices!.offer[pick + 1].length).toBeGreaterThan(0);
    }
  });

  test('shrink: you run straight through your pet door', () => {
    const sim = simAt('notes');
    const ev = run(sim, 60, () => frame(), (s) => s.stageIndex === 1);
    expect(ev.some((e) => e.type === 'beam' && e.transition === 'shrink')).toBe(true);
    expect(sim.stageIndex).toBe(1);
    expect(sim.grounded).toBe(true);
    expect(sim.speed).toBeGreaterThan(sim.stage.baseSpeed * 0.8);
  });

  test('chapters 1 and 2 use different moves, and have lines for them', () => {
    const kinds = (st: StageDef) => {
      const ks = new Set<string>();
      for (const sec of st.sections)
        sec.build({ ob: (k) => ks.add(k), mover: (k) => ks.add(k), convoy() {}, chain: (_l, b, items) => (items.forEach((i) => typeof i === 'string' && ks.add(i)), b), coins() {}, arcOver() {}, special() {}, power: (_l, _b, k) => ks.add(`power:${k}`), zone() {}, moment: (_b, m) => ks.add(`${m.kind}:${m.who ?? ''}`) });
      return ks;
    };
    const one = kinds(STORY[0]);
    const two = kinds(STORY[1]);
    for (const k of ['pose:hedge', 'pose:laser', 'pursuit:mower', 'dance:', 'net', 'decoy', 'roofTop', 'power:gloves']) expect(one.has(k), `ch1 ${k}`).toBe(true);
    for (const k of ['lava:', 'pursuit:cat', 'pose:blanket', 'dance:', 'dart', 'cardwall', 'shelfTop']) expect(two.has(k), `ch2 ${k}`).toBe(true);
    // No slow-downs left.
    for (const st of STORY.slice(0, 2)) expect(st.sections.some((s) => s.breather || (s.pace ?? 1) < 1 && !s.id.startsWith('breather') && s.id !== 'out-the-door' && s.id !== 'floor-level'), st.id).toBe(false);
    for (const st of STORY.slice(0, 2)) for (const k of ['poseOk', 'poseFail', 'chase', 'glide', 'blocked', 'dance'] as const) expect(st.chapter!.moments![k]?.length, `${st.id} ${k}`).toBeGreaterThan(0);
  });
});

describe('bosses fight with the new moves', () => {
  function bossSim(chapter: number) {
    const ch = STORY[chapter];
    const stage: StageDef = { ...ch, sections: [ch.sections[0]], boss: ch.boss };
    const sim = new RunnerSim({ stages: [stage] });
    for (let i = 0; i < 100 && sim.phase === 'countdown'; i++) sim.step(1 / 30, frame());
    return sim;
  }

  test('the salesman: shield his contracts, punch his pen, stomp his clipboard', () => {
    const sim = bossSim(0);
    run(sim, 60, () => frame(), (s) => !!s.boss);
    const b = sim.boss as SalesmanBoss;
    const seen = new Set<string>();
    const ev = run(sim, 90, (s) => {
      seen.add(b.state);
      const contract = s.dyn.some((o) => o.kind === 'contract' && !o.smashed && o.lane === s.lane && o.z - s.d < 6);
      if (b.state === 'pen') {
        if (b.lane === s.lane) return frame(0, [s.lane < 1 ? 'laneRight' : 'laneLeft']);
        if (b.penOut > 0.6 && Math.abs(b.lane - s.lane) === 1) return frame(0, ['punch']);
      }
      if (b.state === 'slow') {
        if (b.lane !== s.lane) return frame(0, [b.lane < s.lane ? 'laneLeft' : 'laneRight']);
        if (b.prompt?.action === 'jump' && s.grounded) return frame(0, ['jump']);
      }
      if ((b.state === 'lead' || b.state === 'zoom') && b.lane === s.lane) return frame(0, [s.lane < 1 ? 'laneRight' : 'laneLeft']);
      return frame(0, [], null, contract ? 'shield' : null);
    }, () => b.done);
    expect(b.won).toBe(true);
    expect(['fliers', 'pen', 'slow'].every((st) => seen.has(st))).toBe(true);
    expect(ev.filter((e) => e.type === 'bossHit').length).toBe(3);
  });

  test('the Smart TV: copy its poses, bounce its beam back with the shield, then the power button', () => {
    const sim = bossSim(1);
    run(sim, 60, () => frame(), (s) => !!s.boss);
    const b = sim.boss as TvBoss;
    const seen = new Set<string>();
    run(sim, 120, (s) => {
      seen.add(b.state);
      const g = nextGate(s);
      if (g) return g.pose === 'crouch' ? (s.crouching ? frame() : frame(0, ['crouch'])) : frame(0, [], null, g.pose);
      if (b.state === 'beam') return frame(0, [], null, 'shield');
      if (b.state === 'steps') {
        if (Math.abs(s.x - b.x) > 0.5) return frame(0, [b.lane < s.lane ? 'laneLeft' : 'laneRight']);
        const step = s.dyn.find((o) => o.def.ride && o.lane === b.lane && o.z > s.d && o.z - s.d < s.speed * 0.2 && o.base + (o.def.top ?? 0) > s.y + 0.3);
        const end = s.support?.kind === 'footstool' && s.support.z + s.support.len - s.d < s.speed * 0.15;
        if ((step || end) && s.grounded) return frame(0, ['jump']);
      }
      return frame();
    }, () => b.done);
    expect(b.won).toBe(true);
    expect(['simon', 'beam', 'steps'].every((st) => seen.has(st))).toBe(true);
  });

  test('tuning sanity', () => {
    expect(TUNE.pursuitSpeed).toBeLessThan(1 + TUNE.sprintGain);
    expect(TUNE.hardLanding).toBeLessThan(-Math.sqrt(2 * TUNE.gravity * (2.9 + 1.9)));
  });
});
