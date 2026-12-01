/**
 * The controller contract. Everything that drives a player — camera, keyboard,
 * phone, remote peer — produces this, so the game never cares where input came from.
 */

export type ActionEvent =
  | { type: 'jump'; big: boolean; t: number }
  | { type: 'dive'; t: number }
  /** A wrist driven fast toward the camera. */
  | { type: 'punch'; hand: 'L' | 'R'; t: number };

/** Running in place, bucketed: drives game speed. */
export type RunState = 'standing' | 'jogging' | 'running';

export interface ControllerState {
  /** -1..+1, continuous; negative = player's left (screen left, mirrored). */
  laneX: number;
  crouch: boolean;
  /** Held while in dive posture. */
  dive: boolean;
  armsUp: boolean;
  /** Both arms straight out to the sides at shoulder height (T-pose, glide). */
  armsOut: boolean;
  /** Both forearms up in front of the face. */
  shield: boolean;
  /** Running-in-place intensity, 0..1. */
  runPace: number;
  runState: RunState;
  tracked: boolean;
  /** 0..1 */
  confidence: number;
  /** Events since the previous poll. */
  events: ActionEvent[];
}

export interface Controller {
  readonly id: string;
  poll(now: number): ControllerState;
  dispose(): void;
}

export const IDLE_STATE: Readonly<Omit<ControllerState, 'events'>> = Object.freeze({
  laneX: 0,
  crouch: false,
  dive: false,
  armsUp: false,
  armsOut: false,
  shield: false,
  runPace: 0,
  runState: 'standing',
  tracked: true,
  confidence: 1,
});
