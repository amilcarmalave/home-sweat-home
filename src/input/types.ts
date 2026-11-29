/**
 * The controller contract. Everything that drives a player — camera, keyboard,
 * phone, remote peer — produces this, so the game never cares where input came from.
 */

export type ActionEvent =
  | { type: 'jump'; big: boolean; t: number }
  | { type: 'dive'; t: number };

export interface ControllerState {
  /** -1..+1, continuous; negative = player's left (screen left, mirrored). */
  laneX: number;
  crouch: boolean;
  /** Held while in dive posture. */
  dive: boolean;
  armsUp: boolean;
  /** Running-in-place intensity, 0..1. */
  runPace: number;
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
  runPace: 0,
  tracked: true,
  confidence: 1,
});
