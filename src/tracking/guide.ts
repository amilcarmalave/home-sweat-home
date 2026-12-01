import type { RunState } from '../input/types';

/** What should happen during one guided step (checked against the recording). */
export type SegmentExpect = Partial<Record<'jump' | 'bigJump' | 'crouch' | 'armsUp' | 'armsOut' | 'shield' | 'punch' | 'laneLeft' | 'laneRight', number>> & {
  /** Majority run state over the second half of the step. */
  runState?: RunState;
};

export interface GuideStep {
  id: string;
  /** Big on-screen instruction. */
  prompt: string;
  durationMs: number;
  expect?: SegmentExpect;
}

/** A step as it actually ran, in the display's clock. */
export interface GuideSegment {
  id: string;
  prompt: string;
  startT: number;
  endT: number;
  expect?: SegmentExpect;
}

const still: SegmentExpect = { jump: 0, crouch: 0, laneLeft: 0, laneRight: 0 };

function times<T>(n: number, make: (i: number) => T[]): T[] {
  return Array.from({ length: n }, (_, i) => make(i)).flat();
}

/** ~85 s: lanes, crouches, small and big jumps, arms up, stillness, jog, run. */
export const GUIDED_SCRIPT: readonly GuideStep[] = [
  { id: 'ready', prompt: 'Stand still', durationMs: 3000, expect: still },
  ...times(2, (i) => [
    { id: `left-${i + 1}`, prompt: 'Step LEFT and hold', durationMs: 2500, expect: { laneLeft: 1 } },
    { id: `center-l-${i + 1}`, prompt: 'Back to the middle', durationMs: 2500, expect: { laneLeft: 0, laneRight: 0 } },
    { id: `right-${i + 1}`, prompt: 'Step RIGHT and hold', durationMs: 2500, expect: { laneRight: 1 } },
    { id: `center-r-${i + 1}`, prompt: 'Back to the middle', durationMs: 2500, expect: { laneLeft: 0, laneRight: 0 } },
  ]),
  ...times(3, (i) => [
    { id: `crouch-${i + 1}`, prompt: 'CROUCH and hold', durationMs: 2500, expect: { crouch: 1, jump: 0 } },
    { id: `stand-${i + 1}`, prompt: 'Stand up', durationMs: 2500, expect: { crouch: 0, jump: 0 } },
  ]),
  ...times(3, (i) => [{ id: `hop-${i + 1}`, prompt: 'Small JUMP!', durationMs: 2000, expect: { jump: 1, bigJump: 0 } }]),
  ...times(3, (i) => [{ id: `big-${i + 1}`, prompt: 'BIG JUMP — arms up!', durationMs: 2500, expect: { bigJump: 1, jump: 0 } }]),
  ...times(2, (i) => [
    { id: `arms-${i + 1}`, prompt: 'ARMS UP and hold', durationMs: 2500, expect: { armsUp: 1 } },
    { id: `arms-down-${i + 1}`, prompt: 'Arms down', durationMs: 2000, expect: { armsUp: 0 } },
  ]),
  ...times(2, (i) => [
    { id: `out-${i + 1}`, prompt: 'ARMS OUT to the sides and hold', durationMs: 2500, expect: { armsOut: 1 } },
    { id: `out-down-${i + 1}`, prompt: 'Arms down', durationMs: 2000, expect: { armsOut: 0 } },
  ]),
  ...times(2, (i) => [
    { id: `shield-${i + 1}`, prompt: 'SHIELD: forearms up in front of your face', durationMs: 2500, expect: { shield: 1 } },
    { id: `shield-down-${i + 1}`, prompt: 'Arms down', durationMs: 2000, expect: { shield: 0 } },
  ]),
  ...times(4, (i) => [
    { id: `punch-${i + 1}`, prompt: i % 2 ? 'PUNCH with your LEFT!' : 'PUNCH with your RIGHT!', durationMs: 2000, expect: { punch: 1 } },
  ]),
  { id: 'still', prompt: 'Stand still', durationMs: 5000, expect: { ...still, runState: 'standing' } },
  { id: 'jog', prompt: 'JOG in place (easy pace)', durationMs: 8000, expect: { runState: 'jogging', jump: 0 } },
  { id: 'run', prompt: 'RUN in place (fast!)', durationMs: 8000, expect: { runState: 'running' } },
  { id: 'cooldown', prompt: 'Stand still', durationMs: 3000, expect: { jump: 0 } },
];

export interface GuideTick {
  index: number;
  step: GuideStep;
  /** True on the first tick of a new step (beep, flash). */
  started: boolean;
  remainingMs: number;
  done: boolean;
}

/** Steps through a script by time and records each step's window. */
export class GuideRunner {
  readonly segments: GuideSegment[] = [];
  private readonly script: readonly GuideStep[];
  private stepStart = 0;
  private index = -1;

  constructor(script: readonly GuideStep[] = GUIDED_SCRIPT) {
    this.script = script;
  }

  start(now: number): void {
    this.stepStart = now;
    this.index = -1;
    this.segments.length = 0;
  }

  tick(now: number): GuideTick {
    let started = false;
    if (this.index === -1) {
      this.index = 0;
      started = true;
    }
    while (this.index < this.script.length && now - this.stepStart >= this.script[this.index].durationMs) {
      const s = this.script[this.index];
      const endT = this.stepStart + s.durationMs;
      this.segments.push({ id: s.id, prompt: s.prompt, startT: this.stepStart, endT, expect: s.expect });
      this.stepStart = endT;
      this.index++;
      started = true;
    }
    const done = this.index >= this.script.length;
    const step = this.script[Math.min(this.index, this.script.length - 1)];
    return {
      index: Math.min(this.index, this.script.length - 1),
      step,
      started: started && !done,
      remainingMs: done ? 0 : step.durationMs - (now - this.stepStart),
      done,
    };
  }
}
