import { Peer, type DataConnection } from 'peerjs';
import { parseMessage, type Message } from './protocol';
import { displayPeerId } from './room';

/** STUN only — no TURN relay, so pose data never routes through a third-party server. */
const PEER_OPTIONS = { config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] } };

export interface Link {
  send(m: Message): void;
  close(): void;
}

export interface DisplayHandlers {
  onReady(): void;
  onMessage(m: Message, from: string): void;
  onConnect(from: string): void;
  onDisconnect(from: string): void;
  /** Peer-level errors (pairing service, id clash). */
  onError(e: unknown): void;
  /** Errors on one phone's connection. */
  onConnError?(e: unknown, from: string): void;
}

/** The display (laptop) waits for phones under a room-specific peer id. */
export interface DisplayLink extends Link {
  /** Mark which connection is the accepted phone (null when it leaves). */
  setActive(id: string | null): void;
  /** Tell an extra phone the display is busy, then close it. */
  reject(id: string): void;
  /** Close one phone's connection (e.g. a stale one being replaced). */
  drop(id: string): void;
}

export function hostDisplay(room: string, h: DisplayHandlers): DisplayLink {
  const peer = new Peer(displayPeerId(room), PEER_OPTIONS);
  const conns = new Map<string, DataConnection>();
  let active: DataConnection | null = null;

  peer.on('open', () => h.onReady());
  peer.on('error', (e) => h.onError(e));
  // Lost the pairing service (not the phone): reconnect so new phones can still find us.
  peer.on('disconnected', () => {
    if (!peer.destroyed) peer.reconnect();
  });
  peer.on('connection', (conn) => {
    conns.set(conn.connectionId, conn);
    conn.on('open', () => h.onConnect(conn.connectionId));
    conn.on('data', (raw) => {
      const m = parseMessage(raw);
      if (m) h.onMessage(m, conn.connectionId);
    });
    conn.on('close', () => {
      conns.delete(conn.connectionId);
      if (active === conn) active = null;
      h.onDisconnect(conn.connectionId);
    });
    conn.on('error', (e) => h.onConnError?.(e, conn.connectionId));
  });

  return {
    send(m) {
      if (active?.open) void active.send(m);
    },
    reject(id) {
      const conn = conns.get(id);
      if (!conn) return;
      if (conn.open) void conn.send({ type: 'busy' } satisfies Message);
      setTimeout(() => conn.close(), 500);
    },
    drop(id) {
      conns.get(id)?.close();
    },
    setActive(id) {
      active = id ? (conns.get(id) ?? null) : null;
    },
    close() {
      peer.destroy();
    },
  };
}

export interface CameraHandlers {
  onOpen(): void;
  onMessage(m: Message): void;
  onClose(): void;
  onError(e: unknown): void;
}

/** The camera (phone) connects to the display for this room. */
export function joinDisplay(room: string, h: CameraHandlers): Link {
  const peer = new Peer(PEER_OPTIONS);
  let conn: DataConnection | null = null;

  peer.on('error', (e) => h.onError(e));
  peer.on('open', () => {
    conn = peer.connect(displayPeerId(room), { serialization: 'json', reliable: false });
    conn.on('open', () => h.onOpen());
    conn.on('data', (raw) => {
      const m = parseMessage(raw);
      if (m) h.onMessage(m);
    });
    conn.on('close', () => h.onClose());
    conn.on('error', (e) => h.onError(e));
  });

  return {
    send(m) {
      if (conn?.open) void conn.send(m);
    },
    close() {
      peer.destroy();
    },
  };
}
