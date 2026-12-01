import type { ActionFrame, ArmPose, GameAction } from '../../src/input/actions';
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

  /** The moves: poses, shield, punch, sprint, lava lanes, gliding, copying power-ups. */
  const moves = (s: RunnerSim): { arms: ArmPose | null; effort: number; act?: ActionFrame } => {
    let arms: ArmPose | null = null;
    let eff = effort;
    if (s.phase !== 'running') return { arms, effort: eff };
    if (s.pursuit) eff = 1;
    const b = s.boss && !s.boss.done ? s.boss : null;
    // Falling from a height: glide.
    if (!s.grounded && s.vy < 0 && s.y - s.groundH > 1.2) arms = 'out';
    // Copy a power-up's move.
    if (s.mimic) {
      if (s.mimic.need === 'punch') return { arms, effort: eff, act: mem.cool-- > 0 ? undefined : act('punch', 3) };
      arms = s.mimic.need === 'crouch' ? null : s.mimic.need;
    }
    // A pose wall coming up: strike its pose.
    const gate = s.gates.find((g) => !g.done && g.z > s.d - 0.1 && g.z - s.d < Math.max(3, s.speed * 0.3));
    if (gate) {
      if (gate.pose === 'crouch') return { arms, effort: eff, act: s.crouching ? undefined : act('crouch', 2) };
      arms = gate.pose;
    }
    // Shield: anything shieldable about to reach you, or the TV's beam on your lane.
    const tta = (o: { z: number; vz: number }) => (o.z - s.d) / Math.max(1, s.speed - o.vz);
    if (s.dyn.some((o) => o.def.shield && !o.smashed && !o.hit && o.lane === s.lane && tta(o) < 0.45 && o.z + o.len > s.d - 0.5)) arms = 'shield';
    if (b instanceof TvBoss && b.state === 'beam' && b.lane === s.lane && (b.charge > 0.6 || b.firing)) arms = 'shield';
    // Punch: the salesman's pen, or something breakable right ahead.
    if (mem.cool <= 0) {
      if (b instanceof SalesmanBoss && b.state === 'pen' && b.penOut > 0.6 && Math.abs(b.lane - s.lane) === 1) return { arms, effort: eff, act: act('punch', 8) };
      const breakable = [...s.track.obstacles.filter((o) => o.z < s.d + 4), ...s.dyn].find(
        (o) => (o.def.punch || s.power === 'gloves') && !o.smashed && !o.hit && o.lane === s.lane && o.z - s.d < 2.6 && o.z - s.d > 0 && !o.def.ride && !o.def.ramp && !o.def.roof && !o.def.vehicle,
      );
      if (breakable) return { arms, effort: eff, act: act('punch', 3) };
      // The floor is lava: get to the safe lane (the next one, near the end of a step).
      const lv = s.lava;
      if (lv) {
        const step = s.track.beatLen * (lv.m.rate ?? 2);
        const i = Math.floor((s.d - lv.m.z) / step);
        const into = (s.d - lv.m.z) / step - i;
        const lanes = lv.m.lanes ?? [];
        const want = into > 0.7 && i + 1 < lanes.length ? lanes[i + 1] : lanes[i];
        const mv = want !== undefined && toward(s, want);
        if (mv) return { arms, effort: eff, act: { ...mv, events: mv.events } };
      }
      // Before the lava starts, line up on its first safe lane.
      const nextLava = s.track.moments.find((m) => m.kind === 'lava' && m.z > s.d && m.z - s.d < 10);
      if (nextLava?.lanes) {
        const mv = toward(s, nextLava.lanes[0]);
        if (mv) return { arms, effort: eff, act: mv };
      }
    }
    return { arms, effort: eff };
  };

  const decide = (s: RunnerSim): ActionFrame => {
    if (s.phase !== 'running' || mem.cool-- > 0) return frame();
    // Stay out of the salesman's lane while he's beside you with the pen.
    const sb = s.boss;
    if (sb instanceof SalesmanBoss && !sb.done && sb.state === 'pen' && sb.lane === s.lane) return act(s.lane < 1 ? 'laneRight' : 'laneLeft', 8);
    if (s.lava) return frame();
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

  return (s: RunnerSim): ActionFrame => {
    const m = moves(s);
    const out = m.act ?? decide(s);
    return { ...out, arms: m.arms, effort: Math.max(out.effort, m.effort) };
  };
}
