/**
 * Detection tuning. Lengths are relative to the player's calibrated body
 * (torso length / shoulder width), never pixels. Defaults are starting points
 * to be tuned against recorded moves on the tracking test page.
 */
export interface DetectorConfig {
  /** Hip offset of this many shoulder widths = laneX ±1. */
  laneSpanShoulders: number;
  /** Middle lane = this x in the camera picture (0.5 = centre), not where calibration happened. */
  laneCenterX: number;
  /** Crouch when the knee-to-hip gap (in torso lengths) < this × the standing gap. */
  crouchKneeGapRatio: number;
  /** Once crouched, stay crouched until the gap is back above this × standing (stops flicker). */
  crouchExitKneeGapRatio: number;
  /** Low-legs rule used by dives: live legRatio < this × calibrated legRatio. */
  crouchLegRatio: number;
  /** 'prone' = lying stomach-down; 'squatThrust' = deep squat, hands on the floor. */
  diveMode: 'prone' | 'squatThrust';
  /** Prone dive when the torso is within this many degrees of horizontal. */
  proneMaxTorsoAngleDeg: number;
  /** Arms up when both wrists are this × torsoLen above the nose. */
  armsUpAboveNoseTorso: number;
  /** Arms out: each wrist at least this many live shoulder widths out from the body's centre line. */
  armsOutReachShoulders: number;
  /** Arms out: wrists within this × torsoLen of shoulder height. */
  armsOutHeightTorso: number;
  /** Shield: wrists within this many shoulder widths of the centre line. */
  shieldWidthShoulders: number;
  /** Punch: wrist toward the camera at least this fast (torso lengths / s, MediaPipe depth)... */
  punchVelTorsoPerSec: number;
  /** ...and at least this far forward from where it was. */
  punchDepthTorso: number;
  punchCooldownMs: number;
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
  /** A jump must lift the hips this × torsoLen above standing height (standing up from a crouch never does). */
  jumpAboveStandingTorso: number;
  /** A hip bounce (up then down) of at least this × torsoLen counts as a running step. */
  bounceTorso: number;
  /** Bigger rises than this are jumps or standing up, not running bounces. */
  bounceMaxTorso: number;
  /** Steps per second at or above which the player is jogging / running. */
  jogStepsPerSec: number;
  runStepsPerSec: number;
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
  laneCenterX: 0.5,
  crouchKneeGapRatio: 0.8,
  crouchExitKneeGapRatio: 0.9,
  crouchLegRatio: 0.75,
  diveMode: 'prone',
  proneMaxTorsoAngleDeg: 35,
  armsUpAboveNoseTorso: 0.1,
  // Arm gestures: provisional until tuned on guided recordings.
  armsOutReachShoulders: 1.5,
  armsOutHeightTorso: 0.35,
  shieldWidthShoulders: 0.6,
  punchVelTorsoPerSec: 2.0,
  punchDepthTorso: 0.3,
  punchCooldownMs: 400,
  minVisibility: 0.5,
  lostGraceMs: 500,
  lowLossHoldMs: 1500,
  teleportFrameWidth: 0.5,
  teleportConfirmFrames: 3,
  // Tuned on the owner's first recording (phone low on the floor, ~18 fps):
  // ankles barely move in that view, so jumps are judged from the hips alone.
  jumpHipVelTorsoPerSec: 1.0,
  jumpAboveStandingTorso: 0.1,
  bounceTorso: 0.03,
  bounceMaxTorso: 0.15,
  jogStepsPerSec: 1.2,
  runStepsPerSec: 2.6,
  kneeLiftTorso: 0.2,
  fullPaceStepsPerSec: 3.0,
  paceWindowMs: 2000,
  maxFrameGapMs: 250,
}) as DetectorConfig;
