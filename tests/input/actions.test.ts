import { describe, expect, test } from 'vitest';
import { ActionHub, type ActionFrame, type ActionSource } from '../../src/input/actions';
import { ControllerActionSource } from '../../src/input/controllerActions';
import { KeyboardActions } from '../../src/input/keyboardActions';
import { TouchActions } from '../../src/input/touchActions';
import { IDLE_STATE, type ActionEvent, type Controller, type ControllerState } from '../../src/input/types';

function key(target: EventTarget, type: 'keydown' | 'keyup', code: string, repeat = false) {
  target.dispatchEvent(new KeyboardEvent(type, { code, repeat }));
}

function actions(f: ActionFrame) {
  return f.events.map((e) => e.action);
}

describe('KeyboardActions', () => {
  test('arrows, WASD, space and shift map to actions', () => {
    const t = new EventTarget();
    const kb = new KeyboardActions(t);
    for (const code of ['ArrowLeft', 'KeyD', 'Space', 'KeyW', 'ArrowDown', 'ShiftLeft']) key(t, 'keydown', code);
    expect(actions(kb.poll(0))).toEqual(['laneLeft', 'laneRight', 'jump', 'jump', 'crouch', 'boost']);
    expect(kb.poll(0).events).toEqual([]);
  });

  test('key repeat does not re-fire; held crouch is reported', () => {
    const t = new EventTarget();
    const kb = new KeyboardActions(t);
    key(t, 'keydown', 'KeyS');
    key(t, 'keydown', 'KeyS', true);
    const f = kb.poll(0);
    expect(actions(f)).toEqual(['crouch']);
    expect(f.crouchHeld).toBe(true);
    key(t, 'keyup', 'KeyS');
    expect(kb.poll(0).crouchHeld).toBe(false);
  });

  test('holding R ramps effort up', () => {
    const t = new EventTarget();
    const kb = new KeyboardActions(t);
    kb.poll(1000);
    key(t, 'keydown', 'KeyR');
    let e = 0;
    for (let ms = 1100; ms <= 3000; ms += 100) e = kb.poll(ms).effort;
    expect(e).toBeGreaterThan(0.9);
  });
});

function pointer(el: HTMLElement, type: string, x: number, y: number, id = 1) {
  const ev = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true }) as MouseEvent & { pointerId: number; pointerType: string };
  Object.defineProperty(ev, 'pointerId', { value: id });
  Object.defineProperty(ev, 'pointerType', { value: 'touch' });
  el.dispatchEvent(ev);
}

describe('TouchActions', () => {
  test('swipes map to lanes, jump and crouch; tap boosts', () => {
    const el = document.createElement('div');
    const tc = new TouchActions(el);
    const swipe = (dx: number, dy: number) => {
      pointer(el, 'pointerdown', 100, 100);
      pointer(el, 'pointermove', 100 + dx, 100 + dy);
      pointer(el, 'pointerup', 100 + dx, 100 + dy);
    };
    swipe(-60, 5);
    swipe(60, -5);
    swipe(4, -60);
    swipe(-4, 60);
    pointer(el, 'pointerdown', 50, 50);
    pointer(el, 'pointerup', 52, 51);
    expect(actions(tc.poll(0))).toEqual(['laneLeft', 'laneRight', 'jump', 'crouch', 'boost']);
  });

  test('finger held after a down-swipe keeps the crouch', () => {
    const el = document.createElement('div');
    const tc = new TouchActions(el);
    pointer(el, 'pointerdown', 100, 100);
    pointer(el, 'pointermove', 100, 160);
    expect(tc.poll(0).crouchHeld).toBe(true);
    pointer(el, 'pointerup', 100, 160);
    expect(tc.poll(0).crouchHeld).toBe(false);
  });

  test('a swipe fires once even if the finger keeps moving', () => {
    const el = document.createElement('div');
    const tc = new TouchActions(el);
    pointer(el, 'pointerdown', 100, 100);
    pointer(el, 'pointermove', 40, 100);
    pointer(el, 'pointermove', 0, 100);
    pointer(el, 'pointerup', 0, 100);
    expect(actions(tc.poll(0))).toEqual(['laneLeft']);
  });
});

class FakeController implements Controller {
  readonly id = 'camera';
  state: Omit<ControllerState, 'events'> = { ...IDLE_STATE };
  pending: ActionEvent[] = [];
  poll(): ControllerState {
    const events = this.pending;
    this.pending = [];
    return { ...this.state, events };
  }
  dispose() {}
}

describe('ControllerActionSource (camera slot)', () => {
  test('arm gestures map to arm poses (up > shield > out) and punches to punch', () => {
    const c = new FakeController();
    const src = new ControllerActionSource(c);
    c.state.armsOut = true;
    expect(src.poll(0).arms).toBe('out');
    c.state.shield = true;
    expect(src.poll(0).arms).toBe('shield');
    c.state.armsUp = true;
    expect(src.poll(0).arms).toBe('up');
    c.state = { ...c.state, armsUp: false, shield: false, armsOut: false };
    expect(src.poll(0).arms).toBeNull();
    c.pending = [{ type: 'punch', hand: 'R', t: 5 }];
    expect(actions(src.poll(10))).toEqual(['punch']);
  });

  test('laneX becomes an absolute lane with hysteresis and step events', () => {
    const c = new FakeController();
    const src = new ControllerActionSource(c);
    c.state.laneX = -0.6;
    let f = src.poll(0);
    expect(f.lane).toBe(-1);
    expect(actions(f)).toEqual(['laneLeft']);
    c.state.laneX = -0.35; // inside the hysteresis band: stay left
    expect(src.poll(0).lane).toBe(-1);
    c.state.laneX = 0.8; // straight across: two steps right
    f = src.poll(0);
    expect(f.lane).toBe(1);
    expect(actions(f)).toEqual(['laneRight', 'laneRight']);
  });

  test('jump, dive, crouch, arms up and run pace', () => {
    const c = new FakeController();
    const src = new ControllerActionSource(c);
    c.pending = [{ type: 'jump', big: false, t: 1 }];
    expect(actions(src.poll(0))).toEqual(['jump']);
    c.state.crouch = true;
    let f = src.poll(0);
    expect(actions(f)).toEqual(['crouch']);
    expect(f.crouchHeld).toBe(true);
    expect(actions(src.poll(0))).toEqual([]); // held, not re-fired
    c.state.crouch = false;
    c.state.armsUp = true;
    c.state.runPace = 0.7;
    f = src.poll(0);
    expect(actions(f)).toEqual(['boost']);
    expect(f.effort).toBeCloseTo(0.7);
    expect(actions(src.poll(0))).toEqual([]);
  });
});

describe('ActionHub', () => {
  test('merges sources: events in time order, held/effort/lane combined', () => {
    const a: ActionSource = {
      id: 'a',
      poll: () => ({ events: [{ action: 'jump', t: 5, source: 'a' }], crouchHeld: false, effort: 0.2, lane: null, tracked: true }),
      dispose() {},
    };
    const b: ActionSource = {
      id: 'b',
      poll: () => ({ events: [{ action: 'laneLeft', t: 2, source: 'b' }], crouchHeld: true, effort: 0.6, lane: -1, tracked: true }),
      dispose() {},
    };
    const f = new ActionHub().add(a).add(b).poll(0);
    expect(actions(f)).toEqual(['laneLeft', 'jump']);
    expect(f.crouchHeld).toBe(true);
    expect(f.effort).toBe(0.6);
    expect(f.lane).toBe(-1);
  });
});
