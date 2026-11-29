import type { Landmark, PoseFrame } from '../tracking/pose';

/** Messages on the phone ↔ display data channel. Landmarks only — never video. */
export type Message =
  /** Phone-clock t / captureT; d = 33 × [x, y, z, visibility], rounded to 4 decimals. */
  | { type: 'frame'; t: number; c: number; d: number[] }
  | { type: 'noPose'; t: number }
  /** Display → phone; t is the display clock. */
  | { type: 'ping'; id: number; t: number }
  /** Phone → display; echoes the ping's t and adds the phone clock. */
  | { type: 'pong'; id: number; t: number; remoteT: number }
  /** aspect = camera image width / height (portrait < 1). */
  | { type: 'status'; fps: number; procMs: number; lens: string; aspect: number }
  /** Display → an extra phone that tried to connect. */
  | { type: 'busy' };

const LANDMARK_COUNT = 33;
const FIELDS = 4;
const round4 = (v: number) => Math.round(v * 1e4) / 1e4;

export function encodeFrame(f: PoseFrame): Message {
  const d: number[] = [];
  for (const l of f.landmarks) d.push(round4(l.x), round4(l.y), round4(l.z), round4(l.visibility));
  return { type: 'frame', t: round4(f.t), c: round4(f.captureT), d };
}

export function decodeFrame(m: Extract<Message, { type: 'frame' }>, toLocal: (t: number) => number): PoseFrame {
  const landmarks: Landmark[] = [];
  for (let i = 0; i < m.d.length; i += FIELDS) {
    landmarks.push({ x: m.d[i], y: m.d[i + 1], z: m.d[i + 2], visibility: m.d[i + 3] });
  }
  return { t: toLocal(m.t), captureT: toLocal(m.c), landmarks };
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Validates an incoming payload; anything unexpected becomes null (never throws). */
export function parseMessage(raw: unknown): Message | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const m = raw as Record<string, unknown>;
  switch (m.type) {
    case 'frame':
      return isNum(m.t) && isNum(m.c) && Array.isArray(m.d) && m.d.length === LANDMARK_COUNT * FIELDS && m.d.every(isNum)
        ? { type: 'frame', t: m.t, c: m.c, d: m.d as number[] }
        : null;
    case 'noPose':
      return isNum(m.t) ? { type: 'noPose', t: m.t } : null;
    case 'ping':
      return isNum(m.id) && isNum(m.t) ? { type: 'ping', id: m.id, t: m.t } : null;
    case 'pong':
      return isNum(m.id) && isNum(m.t) && isNum(m.remoteT) ? { type: 'pong', id: m.id, t: m.t, remoteT: m.remoteT } : null;
    case 'status':
      return isNum(m.fps) && isNum(m.procMs) && typeof m.lens === 'string' && isNum(m.aspect) && m.aspect > 0
        ? { type: 'status', fps: m.fps, procMs: m.procMs, lens: m.lens, aspect: m.aspect }
        : null;
    case 'busy':
      return { type: 'busy' };
    default:
      return null;
  }
}
