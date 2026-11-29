/**
 * Detection tuning. Lengths are relative to the player's calibrated body
 * (torso length / shoulder width), never pixels. Defaults are starting points
 * to be tuned against recorded moves on the tracking test page.
 */
export interface DetectorConfig {
  /** Hip offset of this many shoulder widths = laneX ±1. */
  laneSpanShoulders: number;
  /** Crouch when live legRatio < this × calibrated legRatio. */
  crouchLegRatio: number;
  /** 'prone' = lying stomach-down; 'squatThrust' = deep squat, hands on the floor. */
  diveMode: 'prone' | 'squatThrust';
  /** Prone dive when the torso is within this many degrees of horizontal. */
  proneMaxTorsoAngleDeg: number;
  /** Arms up when both wrists are this × torsoLen above the nose. */
  armsUpAboveNoseTorso: number;
  minVisibility: number;
  /** `tracked` stays true this long after visibility drops. */
  lostGraceMs: number;
  /** Lost while crouching/diving (dropped out of frame) → report dive this long. */
  lowLossHoldMs: number;
  /** A hip-x jump bigger than this (frame widths) is ignored... */
  teleportFrameWidth: number;
  /** ...unless it persists this many consecutive frames. */
  teleportConfirmFrames: number;
  jumpHipVelTorsoPerSec: number;
  jumpAnkleVelTorsoPerSec: number;
  jumpRearmTorso: number;
  /** A knee lift = knee rises this × torsoLen above its standing height. */
  kneeLiftTorso: number;
  /** Steps per second that count as runPace 1. */
  fullPaceStepsPerSec: number;
  paceWindowMs: number;
  /** Frame gaps longer than this reset motion history. */
  maxFrameGapMs: number;
}

export const DEFAULT_CONFIG: DetectorConfig = Object.freeze({
  laneSpanShoulders: 1.5,
  crouchLegRatio: 0.75,
  diveMode: 'prone',
  proneMaxTorsoAngleDeg: 35,
  armsUpAboveNoseTorso: 0.1,
  minVisibility: 0.5,
  lostGraceMs: 500,
  lowLossHoldMs: 1500,
  teleportFrameWidth: 0.5,
  teleportConfirmFrames: 3,
  jumpHipVelTorsoPerSec: 1.5,
  jumpAnkleVelTorsoPerSec: 1.0,
  jumpRearmTorso: 0.05,
  kneeLiftTorso: 0.2,
  fullPaceStepsPerSec: 3.0,
  paceWindowMs: 2000,
  maxFrameGapMs: 250,
}) as DetectorConfig;
