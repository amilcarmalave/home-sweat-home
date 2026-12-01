import type { Calibration } from './calibration';
import type { DetectorConfig } from './config';
import { PoseActionDetector } from './detector';
import type { RunState } from '../input/types';
import type { GuideSegment, SegmentExpect } from './guide';
import type { PoseFrame } from './pose';

export type MoveLabel =
  | 'jump' | 'bigJump' | 'crouch' | 'dive' | 'armsUp' | 'laneLeft' | 'laneRight' | 'run' | 'mixed' | 'guided';

export const MOVE_LABELS: readonly MoveLabel[] = [
  'jump', 'bigJump', 'crouch', 'dive', 'armsUp', 'laneLeft', 'laneRight', 'run', 'mixed',
];

export interface ReplaySummary {
  jump: number;
  bigJump: number;
  dive: number;
  punch: number;
  crouch: number;
  armsUp: number;
  laneLeft: number;
  laneRight: number;
  maxRunPace: number;
}

/** A recorded move: landmark numbers only, never video. */
export interface Recording {
  version: 1;
  label: MoveLabel;
  note?: string;
  fps: number;
  calibration: Calibration;
  frames: PoseFrame[];
  /** Filled in by hand: what the detector should count for this recording. */
  expected?: Partial<Record<keyof ReplaySummary, number>>;
  /** Guided sessions: each step's time window and what should happen in it. */
  segments?: GuideSegment[];
}

/** laneX beyond this counts as being in a side lane. */
export const LANE_SNAP = 0.33;

export function replay(rec: Recording, cfg: Partial<DetectorConfig> = {}): ReplaySummary {
  const det = new PoseActionDetector(rec.calibration, cfg);
  const sum: ReplaySummary = {
    jump: 0, bigJump: 0, dive: 0, punch: 0, crouch: 0, armsUp: 0, laneLeft: 0, laneRight: 0, maxRunPace: 0,
  };
  let crouch = false;
  let armsUp = false;
  let lane = 0;

  for (const f of rec.frames) {
    det.update(f);
    const s = det.poll(f.t);
    for (const e of s.events) {
      if (e.type === 'dive') sum.dive++;
      else if (e.type === 'punch') sum.punch++;
      else if (e.big) sum.bigJump++;
      else sum.jump++;
    }
    if (s.crouch && !crouch) sum.crouch++;
    if (s.armsUp && !armsUp) sum.armsUp++;
    const newLane = s.laneX <= -LANE_SNAP ? -1 : s.laneX >= LANE_SNAP ? 1 : 0;
    if (newLane !== lane && newLane === -1) sum.laneLeft++;
    if (newLane !== lane && newLane === 1) sum.laneRight++;
    crouch = s.crouch;
    armsUp = s.armsUp;
    lane = newLane;
    sum.maxRunPace = Math.max(sum.maxRunPace, s.runPace);
  }
  return sum;
}

export function serializeRecording(rec: Recording): string {
  return JSON.stringify(rec, (_key, value) =>
    typeof value === 'number' ? Math.round(value * 1e4) / 1e4 : value,
  );
}

export function parseRecording(json: string): Recording {
  const rec = JSON.parse(json) as Recording;
  if (rec?.version !== 1) throw new Error('Unsupported recording version');
  return rec;
}

export interface SegmentResult {
  id: string;
  prompt: string;
  expect: SegmentExpect;
  actual: Required<Omit<SegmentExpect, 'runState'>> & { runState: RunState };
  pass: boolean;
}

/** Replays a guided recording and scores every step against what it asked for. */
export function replaySegments(rec: Recording, cfg: Partial<DetectorConfig> = {}): SegmentResult[] {
  const det = new PoseActionDetector(rec.calibration, cfg);
  type Mark = { t: number; kind: string };
  const marks: Mark[] = [];
  const states: { t: number; runState: RunState }[] = [];
  let crouch = false;
  let armsUp = false;
  let armsOut = false;
  let shield = false;
  let lane = 0;
  for (const f of rec.frames) {
    det.update(f);
    const s = det.poll(f.t);
    for (const e of s.events) marks.push({ t: f.t, kind: e.type === 'jump' ? (e.big ? 'bigJump' : 'jump') : e.type });
    if (s.crouch && !crouch) marks.push({ t: f.t, kind: 'crouch' });
    if (s.armsUp && !armsUp) marks.push({ t: f.t, kind: 'armsUp' });
    if (s.armsOut && !armsOut) marks.push({ t: f.t, kind: 'armsOut' });
    if (s.shield && !shield) marks.push({ t: f.t, kind: 'shield' });
    const newLane = s.laneX <= -LANE_SNAP ? -1 : s.laneX >= LANE_SNAP ? 1 : 0;
    if (newLane !== lane && newLane === -1) marks.push({ t: f.t, kind: 'laneLeft' });
    if (newLane !== lane && newLane === 1) marks.push({ t: f.t, kind: 'laneRight' });
    crouch = s.crouch;
    armsUp = s.armsUp;
    armsOut = s.armsOut;
    shield = s.shield;
    lane = newLane;
    states.push({ t: f.t, runState: s.runState });
  }

  return (rec.segments ?? []).map((seg) => {
    const inSeg = (t: number) => t >= seg.startT && t < seg.endT;
    const count = (kind: string) => marks.filter((m) => m.kind === kind && inSeg(m.t)).length;
    const mid = (seg.startT + seg.endT) / 2;
    const late = states.filter((x) => x.t >= mid && x.t < seg.endT);
    const tally = new Map<RunState, number>();
    for (const x of late) tally.set(x.runState, (tally.get(x.runState) ?? 0) + 1);
    const runState = [...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'standing';
    const actual = {
      jump: count('jump'), bigJump: count('bigJump'), crouch: count('crouch'), armsUp: count('armsUp'),
      armsOut: count('armsOut'), shield: count('shield'), punch: count('punch'),
      laneLeft: count('laneLeft'), laneRight: count('laneRight'), runState,
    };
    const expect = seg.expect ?? {};
    const pass = Object.entries(expect).every(([k, v]) => actual[k as keyof typeof actual] === v);
    return { id: seg.id, prompt: seg.prompt, expect, actual, pass };
  });
}
