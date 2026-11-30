import { ActivityEffort, type ActionFrame, type ActionSource, type GameAction, type GameActionEvent } from './actions';

export interface TouchOptions {
  /** Minimum travel in CSS px for a swipe. */
  swipeMinPx?: number;
  /** Max movement for a tap. */
  tapMaxPx?: number;
  /** Max duration of a tap, ms. */
  tapMaxMs?: number;
}

interface Track {
  x: number;
  y: number;
  t: number;
  fired: boolean;
}

/**
 * Touch adapter: swipe left/right = lane, swipe up = jump, swipe down = crouch,
 * tap = boost. Swipes fire as soon as the finger passes the threshold (not on
 * release) so they feel immediate. A finger held after a down-swipe keeps the
 * crouch going. Effort comes from how often the player swipes and taps.
 */
export class TouchActions implements ActionSource {
  readonly id = 'touch';
  private readonly tracks = new Map<number, Track>();
  private events: GameActionEvent[] = [];
  private readonly activity = new ActivityEffort(0.2, 0.5);
  private crouchPointer: number | null = null;
  private readonly swipeMin: number;
  private readonly tapMax: number;
  private readonly tapMs: number;

  constructor(
    private readonly el: HTMLElement,
    opts: TouchOptions = {},
  ) {
    this.swipeMin = opts.swipeMinPx ?? 28;
    this.tapMax = opts.tapMaxPx ?? 14;
    this.tapMs = opts.tapMaxMs ?? 260;
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointercancel', this.onCancel);
  }

  private emit(action: GameAction, t: number) {
    this.events.push({ action, t, source: this.id });
    this.activity.hit(t);
  }

  private readonly onDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.tracks.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), fired: false });
    try {
      this.el.setPointerCapture?.(e.pointerId);
    } catch {
      // Synthetic events in tests can't be captured.
    }
  };

  private readonly onMove = (e: PointerEvent) => {
    const tr = this.tracks.get(e.pointerId);
    if (!tr || tr.fired) return;
    const dx = e.clientX - tr.x;
    const dy = e.clientY - tr.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < this.swipeMin) return;
    tr.fired = true;
    const t = performance.now();
    if (Math.abs(dx) > Math.abs(dy)) this.emit(dx < 0 ? 'laneLeft' : 'laneRight', t);
    else if (dy < 0) this.emit('jump', t);
    else {
      this.emit('crouch', t);
      this.crouchPointer = e.pointerId;
    }
  };

  private readonly onUp = (e: PointerEvent) => {
    const tr = this.tracks.get(e.pointerId);
    this.tracks.delete(e.pointerId);
    if (this.crouchPointer === e.pointerId) this.crouchPointer = null;
    if (!tr || tr.fired) return;
    const t = performance.now();
    const moved = Math.hypot(e.clientX - tr.x, e.clientY - tr.y);
    if (moved <= this.tapMax && t - tr.t <= this.tapMs) this.emit('boost', t);
  };

  private readonly onCancel = (e: PointerEvent) => {
    this.tracks.delete(e.pointerId);
    if (this.crouchPointer === e.pointerId) this.crouchPointer = null;
  };

  poll(now: number): ActionFrame {
    const events = this.events;
    this.events = [];
    return { events, crouchHeld: this.crouchPointer !== null, effort: this.activity.read(now), lane: null, tracked: true };
  }

  dispose(): void {
    this.el.removeEventListener('pointerdown', this.onDown);
    this.el.removeEventListener('pointermove', this.onMove);
    this.el.removeEventListener('pointerup', this.onUp);
    this.el.removeEventListener('pointercancel', this.onCancel);
    this.tracks.clear();
    this.events = [];
  }
}
