import type { ActionFrame, GameAction } from '../../src/input/actions';
import { BillsBoss, FridgeBoss, JumboBoss, SalesmanBoss, TvBoss } from '../../src/game/boss';
import type { RunnerSim } from '../../src/game/sim';

/** A decent (not perfect) player for whole-run tests: dodges, jumps, ducks, rides, and knows each boss. */
export function makeBot(effort = 0.3) {
  const mem = { cool: 0 };
  const frame = (a: GameAction[] = []): ActionFrame => ({ events: a.map((action) => ({ action, t: 0, source: 'bot' })), crouchHeld: false, effort, lane: null, tracked: true });
  const act = (a: GameAction, cool = 6) => {
    mem.cool = cool;
    return frame([a]);
  };
  const toward = (s: RunnerSim, lane: number) => (lane < s.lane ? act('laneLeft', 8) : lane > s.lane ? act('laneRight', 8) : null);

  return (s: RunnerSim): ActionFrame => {
    // Moments: hold still while the scanner looks, run in place flat out to push.
    if (s.moment) return { ...frame(), effort: s.moment.m.kind === 'freeze' ? 0 : 1 };
    if (s.phase !== 'running' || mem.cool-- > 0) return frame();
    const b = s.boss;
    if (b && !b.done) {
      if (b instanceof SalesmanBoss) {
        if (b.state === 'pitch' || b.state === 'slow') {
          const mv = toward(s, b.lane);
          if (mv) return mv;
          if (b.prompt?.action === 'jump' && s.grounded) return act('jump');
          return frame();
        }
        if (b.lane === s.lane) return act(s.lane < 1 ? 'laneRight' : 'laneLeft', 8);
      }
      if (b instanceof TvBoss && b.state === 'steps') {
        const mv = toward(s, b.lane);
        if (mv) return mv;
        const step = s.dyn.find((o) => o.def.ride && o.lane === b.lane && o.z > s.d && o.z - s.d < s.speed * 0.2 && o.base + (o.def.top ?? 0) > s.y + 0.3);
        const end = s.support?.kind === 'footstool' && s.support.z + s.support.len - s.d < s.speed * 0.15;
        if ((step || end) && s.grounded) return act('jump');
        return frame();
      }
      if (b instanceof JumboBoss && b.state === 'park') {
        if (s.support === b.truck) return act('boost', 10);
        const mv = b.truck && toward(s, b.truck.lane);
        if (mv) return mv;
        return frame();
      }
      if (b instanceof FridgeBoss && (b.state === 'warn' || b.state === 'open')) {
        const mv = toward(s, b.doorLane);
        if (mv) return mv;
        if (b.state === 'open') return act('boost', 10);
      }
      if (b instanceof BillsBoss) {
        const pile = s.dyn.find((o) => o.kind === 'envpile' && !o.smashed && o.lane === s.lane && o.z > s.d && o.z - s.d < 3);
        if (pile && !s.crouching) return act('crouch', 4);
      }
    }
    const live = s.track.obstacles
      .filter((o) => o.z - s.d < 40 && o.z + o.len > s.d - 1)
      .concat(s.dyn)
      .filter((o) => !o.hit && !o.smashed && !o.posed && !o.def.ramp && !o.def.roof && !o.def.slide);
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
  };
}
