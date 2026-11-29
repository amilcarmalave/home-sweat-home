const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const ROOM_RE = /^[abcdefghjkmnpqrstuvwxyz23456789]{8}$/;
const STALE_MS = 2000;

/** Short, unambiguous one-time pairing code. */
export function newRoomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

export function displayPeerId(room: string): string {
  return `hsh-${room}-display`;
}

/** The camera page URL next to the current page, carrying the room code. */
export function cameraUrl(pageHref: string, room: string): string {
  const url = new URL('camera.html', pageHref);
  url.search = `?room=${room}`;
  url.hash = '';
  return url.toString();
}

export function roomFromUrl(href: string): string | null {
  const room = new URL(href).searchParams.get('room');
  return room && ROOM_RE.test(room) ? room : null;
}

/** Only one phone per display: the first one wins. */
export function acceptConnection(current: string | null, _incoming: string): 'accept' | 'reject' {
  return current === null ? 'accept' : 'reject';
}

export type LinkStatus = 'waiting' | 'connected' | 'stale';

export function linkStatus(connected: boolean, lastMessageLocal: number | null, now: number): LinkStatus {
  if (!connected) return 'waiting';
  if (lastMessageLocal !== null && now - lastMessageLocal > STALE_MS) return 'stale';
  return 'connected';
}
