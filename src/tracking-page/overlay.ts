import type { PoseFrame } from '../tracking/pose';

const BONES: [number, number][] = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28],
];
const JOINTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

/** Draws the (already mirrored) skeleton; low-visibility joints are faded. */
export function drawSkeleton(ctx: CanvasRenderingContext2D, f: PoseFrame, w: number, h: number): void {
  const lm = f.landmarks;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const [a, b] of BONES) {
    const v = Math.min(lm[a].visibility, lm[b].visibility);
    ctx.strokeStyle = `rgba(232, 87, 42, ${v < 0.5 ? 0.25 : 0.9})`;
    ctx.beginPath();
    ctx.moveTo(lm[a].x * w, lm[a].y * h);
    ctx.lineTo(lm[b].x * w, lm[b].y * h);
    ctx.stroke();
  }
  for (const i of JOINTS) {
    ctx.fillStyle = lm[i].visibility < 0.5 ? 'rgba(255,255,255,0.3)' : '#fff';
    ctx.beginPath();
    ctx.arc(lm[i].x * w, lm[i].y * h, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}
