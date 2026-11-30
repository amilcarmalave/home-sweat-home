import { describe, expect, test } from 'vitest';
import type { ActionFrame, GameAction } from '../../src/input/actions';
import { SalesmanBoss } from '../../src/game/boss';
import { buildTrack } from '../../src/game/content';
import { SESSIONS, transitionBetween } from '../../src/game/session';
import { RunnerSim, type GameEvent } from '../../src/game/sim';

const DT = 1 / 30;
const frame = (a: GameAction[] = []): ActionFrame => ({ events: a.map((action) => ({ action, t: 0, source: 'bot' })), crouchHeld: false, effort: 0.3, lane: null, tracked: true });

/** A decent (not perfect) player: dodges walls, jumps hurdles, ducks bars, uses arms up, fights bosses. */
function bot(s: RunnerSim, mem: { cool: number }): ActionFrame {
  if (s.phase !== 'running' || mem.cool-- > 0) return frame();
  const act = (a: GameAction, cool = 6) => {
    mem.cool = cool;
    return frame([a]);
  };
  const b = s.boss;
  if (b && !b.done) {
    if (b.prompt?.action === 'arms') return act('boost', 10);
    if (b instanceof SalesmanBoss) {
      if (b.state === 'pitch' || b.state === 'slow') {
        if (b.lane !== s.lane) return act(b.lane < s.lane ? 'laneLeft' : 'laneRight', 8);
        if (b.prompt?.action === 'jump' && s.grounded) return act('jump');
        return frame();
      }
      if (b.lane === s.lane) return act(s.lane < 1 ? 'laneRight' : 'laneLeft', 8);
    }
  }
  const near = s.track.obstacles.filter((o) => o.z - s.d < 30 && o.z + o.len > s.d - 1).concat(s.dyn);
  const live = near.filter((o) => !o.hit && !o.smashed && !o.posed && !o.def.ramp && !o.def.roof);
  if (live.some((o) => o.def.pose && o.z - s.d < 15 && o.z - s.d > 2)) return act('boost');
  const ahead = live
    .filter((o) => Math.abs(o.x - s.x) < 1 && o.z + o.len > s.d - 0.3 && o.z - s.d < 25 && s.y + 1.8 > o.base && s.y < o.base + (o.def.top ?? 3) + 0.5)
    .sort((a, c) => a.z - c.z)[0];
  if (!ahead) return frame();
  const gap = ahead.z - s.d;
  const closing = s.speed - ahead.vz;
  const t = ahead.def.type;
  const wall = t === 'block' && !ahead.def.ride && !ahead.def.stomp;
  if (wall && gap < 14) {
    const free = (lane: number) => !live.some((o) => o.lane === lane && o.z + o.len > s.d - 1 && o.z < s.d + 22 && o.def.type === 'block' && !o.def.ride && !o.def.pose && o.base < s.y + 1);
    const opts = [s.lane - 1, s.lane + 1].filter((l) => l >= -1 && l <= 1 && free(l));
    if (opts.length) return act(opts[0] < s.lane ? 'laneLeft' : 'laneRight', 8);
  }
  if (!wall && t !== 'high' && gap < closing * 0.24 && gap > 0 && s.grounded) return act('jump');
  if (t === 'high' && gap < closing * 0.25 && !s.crouching) return act('crouch');
  if (s.boost >= 1 && !s.boosting && !b) return act('boost');
  return frame();
}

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
    const mem = { cool: 0 };
    const ev: GameEvent[] = [];
    let t = 0;
    for (; t < 40 * 60 && sim.phase !== 'finished'; t += DT) {
      sim.step(DT, bot(sim, mem));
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
