import { ActivityEffort, type ActionFrame, type ArmPose, type ActionSource, type GameAction, type GameActionEvent } from './actions';

const KEYMAP: Record<string, GameAction> = {
  ArrowLeft: 'laneLeft',
  KeyA: 'laneLeft',
  ArrowRight: 'laneRight',
  KeyD: 'laneRight',
  ArrowUp: 'jump',
  KeyW: 'jump',
  Space: 'jump',
  ArrowDown: 'crouch',
  KeyS: 'crouch',
  ShiftLeft: 'boost',
  ShiftRight: 'boost',
  KeyF: 'punch',
  KeyJ: 'punch',
};

/** Held keys for arm poses (first wins): E shield, Q arms out, Shift arms up. */
const ARM_KEYS: [string[], ArmPose][] = [
  [['KeyE', 'KeyK'], 'shield'],
  [['KeyQ', 'KeyL'], 'out'],
  [['ShiftLeft', 'ShiftRight'], 'up'],
];

const CROUCH_KEYS = ['ArrowDown', 'KeyS'];
const ARM_CODES = new Set(ARM_KEYS.flatMap(([k]) => k));

/**
 * Keyboard adapter: arrows / WASD for lanes, jump and crouch, Space jumps,
 * Shift boosts. Holding R is "running in place" (effort ramps to 1);
 * otherwise effort comes from how busy the keys are.
 */
export class KeyboardActions implements ActionSource {
  readonly id = 'keyboard';
  private readonly held = new Set<string>();
  private events: GameActionEvent[] = [];
  private readonly activity = new ActivityEffort();
  private runLevel = 0;
  private lastPoll = 0;

  constructor(private readonly target: EventTarget = window) {
    target.addEventListener('keydown', this.onDown);
    target.addEventListener('keyup', this.onUp);
    target.addEventListener('blur', this.onBlur);
  }

  private readonly onDown = (e: Event) => {
    const k = e as KeyboardEvent;
    const action = KEYMAP[k.code];
    if ((action || ARM_CODES.has(k.code)) && typeof k.preventDefault === 'function') k.preventDefault();
    if (k.repeat) return;
    this.held.add(k.code);
    const t = performance.now();
    if (ARM_CODES.has(k.code)) this.activity.hit(t);
    if (!action) return;
    this.events.push({ action, t, source: this.id });
    this.activity.hit(t);
  };

  private readonly onUp = (e: Event) => {
    this.held.delete((e as KeyboardEvent).code);
  };

  private readonly onBlur = () => this.held.clear();

  poll(now: number): ActionFrame {
    const dt = this.lastPoll ? Math.min(0.25, (now - this.lastPoll) / 1000) : 0;
    this.lastPoll = now;
    const target = this.held.has('KeyR') ? 1 : 0;
    // Ramp ~1.5 s up, ~1 s down: feels like speeding up, not a switch.
    this.runLevel += Math.sign(target - this.runLevel) * Math.min(Math.abs(target - this.runLevel), dt * (target ? 0.7 : 1));
    const events = this.events;
    this.events = [];
    return {
      events,
      crouchHeld: CROUCH_KEYS.some((k) => this.held.has(k)),
      effort: Math.max(this.runLevel, this.activity.read(now)),
      lane: null,
      tracked: true,
      arms: ARM_KEYS.find(([keys]) => keys.some((c) => this.held.has(c)))?.[1] ?? null,
    };
  }

  dispose(): void {
    this.target.removeEventListener('keydown', this.onDown);
    this.target.removeEventListener('keyup', this.onUp);
    this.target.removeEventListener('blur', this.onBlur);
    this.held.clear();
    this.events = [];
  }
}
