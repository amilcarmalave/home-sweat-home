import { describe, expect, test, beforeEach } from 'vitest';
import { KeyboardController } from '../../src/input/keyboard';

function key(target: EventTarget, type: 'keydown' | 'keyup', code: string, repeat = false) {
  target.dispatchEvent(new KeyboardEvent(type, { code, repeat }));
}

describe('KeyboardController', () => {
  let target: EventTarget;
  let kb: KeyboardController;

  beforeEach(() => {
    target = new EventTarget();
    kb = new KeyboardController(target);
  });

  test('arrow keys set laneX', () => {
    key(target, 'keydown', 'ArrowLeft');
    expect(kb.poll(0).laneX).toBe(-1);
    key(target, 'keyup', 'ArrowLeft');
    expect(kb.poll(0).laneX).toBe(0);
    key(target, 'keydown', 'ArrowRight');
    expect(kb.poll(0).laneX).toBe(1);
    key(target, 'keydown', 'ArrowLeft');
    expect(kb.poll(0).laneX).toBe(0);
  });

  test('space emits one jump per press', () => {
    key(target, 'keydown', 'Space');
    key(target, 'keydown', 'Space', true);
    const s = kb.poll(10);
    expect(s.events).toHaveLength(1);
    expect(s.events[0]).toMatchObject({ type: 'jump', big: false });
    expect(kb.poll(20).events).toEqual([]);
  });

  test('ArrowUp also jumps', () => {
    key(target, 'keydown', 'ArrowUp');
    expect(kb.poll(0).events[0]).toMatchObject({ type: 'jump', big: false });
  });

  test('KeyB emits big jump', () => {
    key(target, 'keydown', 'KeyB');
    expect(kb.poll(0).events[0]).toMatchObject({ type: 'jump', big: true });
  });

  test('held states', () => {
    key(target, 'keydown', 'ArrowDown');
    expect(kb.poll(0).crouch).toBe(true);
    key(target, 'keyup', 'ArrowDown');

    key(target, 'keydown', 'KeyZ');
    const s = kb.poll(0);
    expect(s.dive).toBe(true);
    expect(s.events.filter((e) => e.type === 'dive')).toHaveLength(1);
    key(target, 'keyup', 'KeyZ');

    key(target, 'keydown', 'KeyA');
    expect(kb.poll(0).armsUp).toBe(true);

    key(target, 'keydown', 'KeyR');
    expect(kb.poll(0).runPace).toBe(1);
    expect(kb.poll(0).runState).toBe('running');
    key(target, 'keyup', 'KeyR');
    expect(kb.poll(0).runPace).toBe(0);
  });

  test('always tracked with full confidence', () => {
    const s = kb.poll(0);
    expect(s.tracked).toBe(true);
    expect(s.confidence).toBe(1);
  });

  test('dispose removes listeners', () => {
    kb.dispose();
    key(target, 'keydown', 'ArrowLeft');
    expect(kb.poll(0).laneX).toBe(0);
  });
});
