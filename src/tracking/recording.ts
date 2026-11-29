import type { Calibration } from './calibration';
import type { DetectorConfig } from './config';
import { PoseActionDetector } from './detector';
import type { PoseFrame } from './pose';

export type MoveLabel =
  | 'jump' | 'bigJump' | 'crouch' | 'dive' | 'armsUp' | 'laneLeft' | 'laneRight' | 'run' | 'mixed';

export const MOVE_LABELS: readonly MoveLabel[] = [
  'jump', 'bigJump', 'crouch', 'dive', 'armsUp', 'laneLeft', 'laneRight', 'run', 'mixed',
];

export interface ReplaySummary {
  jump: number;
  bigJump: number;
  dive: number;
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
}

/** laneX beyond this counts as being in a side lane. */
export const LANE_SNAP = 0.33;

export function replay(rec: Recording, cfg: Partial<DetectorConfig> = {}): ReplaySummary {
  const det = new PoseActionDetector(rec.calibration, cfg);
  const sum: ReplaySummary = {
    jump: 0, bigJump: 0, dive: 0, crouch: 0, armsUp: 0, laneLeft: 0, laneRight: 0, maxRunPace: 0,
  };
  let crouch = false;
  let armsUp = false;
  let lane = 0;

  for (const f of rec.frames) {
    det.update(f);
    const s = det.poll(f.t);
    for (const e of s.events) {
      if (e.type === 'dive') sum.dive++;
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
