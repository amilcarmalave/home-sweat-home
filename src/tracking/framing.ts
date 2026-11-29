import { LM, hipCenter, minVisibility, type PoseFrame } from './pose';

export type FramingHint = 'no-body' | 'feet-cut-off' | 'head-cut-off' | 'off-center';

export const FRAMING_TEXT: Record<FramingHint, string> = {
  'no-body': 'Step into the frame',
  'feet-cut-off': 'Feet cut off — move back or lower the phone',
  'head-cut-off': 'Head cut off — move back or tilt the phone up',
  'off-center': 'Move to the middle',
};

const MIN_VISIBILITY = 0.5;
const EDGE_BOTTOM = 0.97;
const EDGE_TOP = 0.02;
const CENTER_MIN = 0.2;
const CENTER_MAX = 0.8;

/** What is wrong with how the player is framed, or null when they're fully in view. */
export function framingHint(f: PoseFrame | null): FramingHint | null {
  if (!f) return 'no-body';
  const lm = f.landmarks;
  const ankles = [LM.L_ANKLE, LM.R_ANKLE];
  if (minVisibility(f, ankles) < MIN_VISIBILITY || Math.max(lm[LM.L_ANKLE].y, lm[LM.R_ANKLE].y) > EDGE_BOTTOM) {
    return 'feet-cut-off';
  }
  if (lm[LM.NOSE].visibility < MIN_VISIBILITY || lm[LM.NOSE].y < EDGE_TOP) return 'head-cut-off';
  const hx = hipCenter(f).x;
  if (hx < CENTER_MIN || hx > CENTER_MAX) return 'off-center';
  return null;
}
