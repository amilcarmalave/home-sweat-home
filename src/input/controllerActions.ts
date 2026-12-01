import type { ActionFrame, ActionSource, GameActionEvent } from './actions';
import type { Controller } from './types';

export interface ControllerActionOptions {
  /** |laneX| above this enters a side lane. */
  enter?: number;
  /** |laneX| below this returns to the middle (hysteresis). */
  exit?: number;
}

/**
 * Bridges any body `Controller` (the camera's PoseActionDetector, a phone,
 * a remote peer) into game actions. This is the slot the camera tracker
 * plugs into: `hub.add(new ControllerActionSource(detector, 'camera'))`.
 *
 * - laneX → absolute `lane` (with hysteresis) plus laneLeft/laneRight events
 * - jump event → jump; dive event → crouch (dive is a harder crouch for now)
 * - crouch / dive held → crouchHeld
 * - armsUp rising edge → boost; arms held: up > shield > out
 * - punch event → punch
 * - runPace → effort; tracked passes through
 */
export class ControllerActionSource implements ActionSource {
  private lane: -1 | 0 | 1 = 0;
  private armsWasUp = false;
  private wasCrouch = false;
  private readonly enter: number;
  private readonly exit: number;

  constructor(
    private readonly controller: Controller,
    readonly id = controller.id,
    opts: ControllerActionOptions = {},
  ) {
    this.enter = opts.enter ?? 0.5;
    this.exit = opts.exit ?? 0.3;
  }

  private laneFor(x: number): -1 | 0 | 1 {
    if (this.lane === 0) return x <= -this.enter ? -1 : x >= this.enter ? 1 : 0;
    // In a side lane: leave it only once clearly back toward the middle.
    const side = this.lane;
    if (side * x < this.exit) return x * -side >= this.enter ? (-side as -1 | 1) : 0;
    return side;
  }

  poll(now: number): ActionFrame {
    const s = this.controller.poll(now);
    const events: GameActionEvent[] = [];
    for (const e of s.events) {
      if (e.type === 'jump') events.push({ action: 'jump', t: e.t, source: this.id });
      else if (e.type === 'dive') events.push({ action: 'crouch', t: e.t, source: this.id });
      else if (e.type === 'punch') events.push({ action: 'punch', t: e.t, source: this.id });
    }
    if (s.tracked) {
      const next = this.laneFor(s.laneX);
      let cur = this.lane;
      while (cur !== next) {
        const step = next < cur ? -1 : 1;
        events.push({ action: step < 0 ? 'laneLeft' : 'laneRight', t: now, source: this.id });
        cur = (cur + step) as -1 | 0 | 1;
      }
      this.lane = next;
    }
    if (s.armsUp && !this.armsWasUp) events.push({ action: 'boost', t: now, source: this.id });
    this.armsWasUp = s.armsUp;
    if (s.crouch && events.every((e) => e.action !== 'crouch') && !this.wasCrouch) {
      events.push({ action: 'crouch', t: now, source: this.id });
    }
    this.wasCrouch = s.crouch || s.dive;
    events.sort((a, b) => a.t - b.t);
    return {
      events,
      crouchHeld: s.crouch || s.dive,
      effort: Math.max(0, Math.min(1, s.runPace)),
      lane: s.tracked ? this.lane : null,
      tracked: s.tracked,
      arms: s.armsUp ? 'up' : s.shield ? 'shield' : s.armsOut ? 'out' : null,
    };
  }

  dispose(): void {
    this.controller.dispose();
  }
}
