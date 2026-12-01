import { IDLE_STATE, type ActionEvent, type Controller, type ControllerState } from './types';

/**
 * Keyboard stand-in for the body controller (development and testing).
 * Arrows = lanes/jump/crouch, Space = jump, B = big jump, Z = dive,
 * A = arms up, Q = arms out, E = shield, F = punch, R = running in place.
 */
export class KeyboardController implements Controller {
  readonly id: string;
  private readonly held = new Set<string>();
  private events: ActionEvent[] = [];
  private readonly target: EventTarget;

  constructor(target: EventTarget = window, id = 'keyboard') {
    this.target = target;
    this.id = id;
    target.addEventListener('keydown', this.onDown);
    target.addEventListener('keyup', this.onUp);
  }

  private readonly onDown = (e: Event) => {
    const k = e as KeyboardEvent;
    if (k.repeat) return;
    this.held.add(k.code);
    const t = performance.now();
    if (k.code === 'Space' || k.code === 'ArrowUp') this.events.push({ type: 'jump', big: false, t });
    else if (k.code === 'KeyB') this.events.push({ type: 'jump', big: true, t });
    else if (k.code === 'KeyZ') this.events.push({ type: 'dive', t });
    else if (k.code === 'KeyF') this.events.push({ type: 'punch', hand: 'R', t });
  };

  private readonly onUp = (e: Event) => {
    this.held.delete((e as KeyboardEvent).code);
  };

  poll(_now: number): ControllerState {
    const left = this.held.has('ArrowLeft');
    const right = this.held.has('ArrowRight');
    const events = this.events;
    this.events = [];
    return {
      ...IDLE_STATE,
      laneX: left === right ? 0 : left ? -1 : 1,
      crouch: this.held.has('ArrowDown'),
      dive: this.held.has('KeyZ'),
      armsUp: this.held.has('KeyA'),
      armsOut: this.held.has('KeyQ'),
      shield: this.held.has('KeyE'),
      runPace: this.held.has('KeyR') ? 1 : 0,
      runState: this.held.has('KeyR') ? 'running' : 'standing',
      events,
    };
  }

  dispose(): void {
    this.target.removeEventListener('keydown', this.onDown);
    this.target.removeEventListener('keyup', this.onUp);
    this.held.clear();
    this.events = [];
  }
}
