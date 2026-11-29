import type { Calibration } from './calibration';
import type { DetectorConfig } from './config';
import {
  LM, ankleCenter, hipCenter, keyVisibility, minVisibility, shoulderCenter, torsoLength, type PoseFrame,
} from './pose';

/** What a single frame says about the player's posture (no history). */
export interface PostureReading {
  visible: boolean;
  hipX: number;
  laneX: number;
  crouch: boolean;
  dive: boolean;
  armsUp: boolean;
  confidence: number;
}

const TORSO_LANDMARKS = [LM.L_SHOULDER, LM.R_SHOULDER, LM.L_HIP, LM.R_HIP];
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function readPosture(f: PoseFrame, cal: Calibration, cfg: DetectorConfig): PostureReading {
  const lm = f.landmarks;
  const hip = hipCenter(f);
  const shoulder = shoulderCenter(f);

  const laneX = clamp((hip.x - cal.centerX) / (cfg.laneSpanShoulders * cal.shoulderWidth), -1, 1);

  const torsoAngle = (Math.atan2(Math.abs(shoulder.y - hip.y), Math.abs(shoulder.x - hip.x)) * 180) / Math.PI;
  const horizontal = torsoAngle <= cfg.proneMaxTorsoAngleDeg;

  // Leg/torso proportion from the live frame: unaffected by distance to the camera.
  const legRatio = (ankleCenter(f).y - hip.y) / Math.max(torsoLength(f), 1e-6);
  const lowLegs = legRatio < cfg.crouchLegRatio * cal.legRatio;

  const wristsBelowKnees =
    Math.min(lm[LM.L_WRIST].y, lm[LM.R_WRIST].y) > Math.max(lm[LM.L_KNEE].y, lm[LM.R_KNEE].y);
  // Prone: lying sideways (horizontal torso with hips down at foot level, so bending at the
  // waist doesn't count) or falling forward toward a low camera (shoulders drop below the
  // standing knee height; the torso looks short and upright from that angle).
  const proneSideways = horizontal && lowLegs;
  const proneForward = shoulder.y > cal.kneeY;
  const dive = cfg.diveMode === 'prone' ? proneSideways || proneForward : lowLegs && wristsBelowKnees;
  const crouch = lowLegs && !dive;

  const armsLine = lm[LM.NOSE].y - cfg.armsUpAboveNoseTorso * cal.torsoLen;
  const armsUp = lm[LM.L_WRIST].y < armsLine && lm[LM.R_WRIST].y < armsLine;

  // Lying down often hides the ankles; in prone mode a horizontal torso is enough.
  const keyVis = keyVisibility(f);
  const torsoVis = minVisibility(f, TORSO_LANDMARKS);
  const proneVisible = cfg.diveMode === 'prone' && horizontal && torsoVis >= cfg.minVisibility;
  const visible = keyVis >= cfg.minVisibility || proneVisible;

  return {
    visible,
    hipX: hip.x,
    laneX,
    crouch,
    dive,
    armsUp,
    confidence: keyVis >= cfg.minVisibility ? keyVis : proneVisible ? torsoVis : keyVis,
  };
}
