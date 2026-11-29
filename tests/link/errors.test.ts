import { describe, expect, test } from 'vitest';
import { describeLinkError } from '../../src/link/errors';

const peerErr = (type: string, message = 'x') => Object.assign(new Error(message), { type });

describe('describeLinkError', () => {
  test.each([
    ['peer-unavailable', 'Display not found'],
    ['network', "Can't reach the pairing service"],
    ['server-error', "Can't reach the pairing service"],
    ['webrtc', "Phone and laptop can't see each other"],
    ['browser-incompatible', "This browser can't connect"],
    ['unavailable-id', 'Display already open'],
    ['disconnected', "Can't reach the pairing service"],
    ['negotiation-failed', "Phone and laptop can't see each other"],
  ])('%s has a specific title', (type, title) => {
    expect(describeLinkError(peerErr(type)).title).toBe(title);
  });

  test('ICE failure mentions guest network and VPN', () => {
    const d = describeLinkError(new Error('ICE connection failed'));
    expect(d.title).toBe("Phone and laptop can't see each other");
    expect(d.detail).toMatch(/guest/);
    expect(d.detail).toMatch(/VPN/);
  });

  test('unknown error keeps its message', () => {
    const d = describeLinkError(new Error('boom'));
    expect(d.title).toBe('Connection failed');
    expect(d.detail).toContain('boom');
  });
});

test('isFatalDisplayError: only peer-level failures stop the display', async () => {
  const { isFatalDisplayError } = await import('../../src/link/errors');
  expect(isFatalDisplayError(peerErr('unavailable-id'))).toBe(true);
  expect(isFatalDisplayError(peerErr('browser-incompatible'))).toBe(true);
  expect(isFatalDisplayError(peerErr('negotiation-failed'))).toBe(false);
  expect(isFatalDisplayError(peerErr('connection-closed'))).toBe(false);
  expect(isFatalDisplayError(peerErr('network'))).toBe(false);
});
