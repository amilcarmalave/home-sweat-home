import { describe, expect, test } from 'vitest';
import { acceptConnection, cameraUrl, displayPeerId, linkStatus, newRoomId, roomFromUrl } from '../../src/link/room';

describe('rooms', () => {
  test('newRoomId is 8 safe chars and varies', () => {
    const a = newRoomId();
    expect(a).toMatch(/^[abcdefghjkmnpqrstuvwxyz23456789]{8}$/);
    expect(new Set(Array.from({ length: 20 }, newRoomId)).size).toBe(20);
  });

  test('displayPeerId', () => expect(displayPeerId('abcd2345')).toBe('hsh-abcd2345-display'));

  test('cameraUrl / roomFromUrl round-trip', () => {
    const url = cameraUrl('https://x.github.io/home-sweat-home/display.html?src=phone#d', 'abcd2345');
    expect(url).toBe('https://x.github.io/home-sweat-home/camera.html?room=abcd2345');
    expect(roomFromUrl(url)).toBe('abcd2345');
  });

  test('roomFromUrl rejects bad ids', () => {
    expect(roomFromUrl('https://x/camera.html')).toBeNull();
    expect(roomFromUrl('https://x/camera.html?room=short')).toBeNull();
    expect(roomFromUrl('https://x/camera.html?room=ABCD2345')).toBeNull();
    expect(roomFromUrl('https://x/camera.html?room=abcd23451')).toBeNull();
  });

  test('second phone is rejected while the first is live', () => {
    expect(acceptConnection('peer1', 'connected')).toBe('reject');
    expect(acceptConnection(null, 'waiting')).toBe('accept');
  });

  test('a stale phone is replaced by the reconnecting one', () => {
    expect(acceptConnection('peer1', 'stale')).toBe('replace');
  });

  test('link goes stale after 2 s of silence', () => {
    expect(linkStatus(true, 1000, 3001)).toBe('stale');
    expect(linkStatus(true, 1000, 2900)).toBe('connected');
    expect(linkStatus(true, null, 0)).toBe('connected');
    expect(linkStatus(false, null, 0)).toBe('waiting');
  });
});
