import { drawSkeleton } from '../display-page/overlay';
import { describeLinkError } from '../link/errors';
import { joinDisplay, type Link } from '../link/peer';
import { encodeFrame } from '../link/protocol';
import { roomFromUrl } from '../link/room';
import { FRAMING_TEXT, framingHint } from '../tracking/framing';
import type { PoseFrame } from '../tracking/pose';
import { describeCameraError, listCameras, startPoseSource, type PoseSource } from '../tracking/poseSource';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const video = $<HTMLVideoElement>('video');
const canvas = $<HTMLCanvasElement>('overlay');
const ctx = canvas.getContext('2d')!;
const lensSel = $<HTMLSelectElement>('lens');
const linkState = $('link-state');
const frameState = $('frame-state');

const MAX_FPS = 30;
const STATUS_INTERVAL_MS = 1000;
const LENS_KEY = 'hsh.cameraId';

const room = roomFromUrl(location.href);
let source: PoseSource | null = null;
let link: Link | null = null;
let lastFrame: PoseFrame | null = null;
let statusTimer = 0;
let wakeLock: { release(): Promise<void> } | null = null;
let busy = false;

function savedLens(): string | undefined {
  try {
    return localStorage.getItem(LENS_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

function saveLens(id: string) {
  try {
    localStorage.setItem(LENS_KEY, id);
  } catch {
    // Remembering the lens is a convenience only.
  }
}

function showError(e: { title: string; detail: string }) {
  $('error').hidden = false;
  $('error-title').textContent = e.title;
  $('error-detail').textContent = e.detail;
}

function setLinkState(text: string, cls: '' | 'ok' | 'bad') {
  linkState.textContent = text;
  linkState.className = `state ${cls}`;
}

// ---------- camera ----------

async function startCamera(deviceId?: string) {
  source?.stop();
  source = null;
  try {
    source = await startPoseSource({
      video,
      deviceId,
      facingMode: 'environment',
      maxFps: MAX_FPS,
      onFrame: (f) => {
        lastFrame = f;
        link?.send(encodeFrame(f));
      },
      onNoPose: (t) => {
        lastFrame = null;
        link?.send({ type: 'noPose', t });
      },
    });
  } catch (err) {
    if (deviceId) {
      // The saved lens may be gone (different phone, revoked permission): forget it and use the default back camera.
      try {
        localStorage.removeItem(LENS_KEY);
      } catch {
        // ignore
      }
      return startCamera(undefined);
    }
    throw err;
  }
  document.querySelector<HTMLElement>('.preview')!.style.aspectRatio = String(source.aspect);
  await fillLenses();
}

async function fillLenses() {
  const cams = await listCameras();
  const current = source?.label;
  lensSel.replaceChildren(
    ...cams.map((c) => {
      const o = new Option(c.label, c.deviceId);
      o.selected = c.label === current;
      return o;
    }),
  );
  const tip = $('tip');
  tip.textContent = /wide|ultra/i.test(current ?? '')
    ? 'Ultra-wide lens: put the phone sideways (landscape) about 2 m away.'
    : 'Main lens: phone upright (portrait), stand 2.5–3 m back. If the list has an ultra-wide lens, pick it.';
}

// ---------- link ----------

function connect() {
  if (!room) return;
  setLinkState('Connecting…', '');
  link = joinDisplay(room, {
    onOpen: () => setLinkState('Connected — look at your laptop', 'ok'),
    onClose: () => {
      if (!busy) setLinkState('Disconnected — scan the QR code again', 'bad');
    },
    onError: (e) => {
      const d = describeLinkError(e);
      setLinkState(`${d.title}. ${d.detail}`, 'bad');
    },
    onMessage: (m) => {
      if (m.type === 'ping') link?.send({ type: 'pong', id: m.id, t: m.t, remoteT: performance.now() });
      else if (m.type === 'busy') {
        busy = true;
        setLinkState('Another phone is already connected to this display', 'bad');
      }
    },
  });
  statusTimer = window.setInterval(() => {
    if (!source) return;
    link?.send({
      type: 'status',
      fps: source.fps,
      procMs: Math.round(source.captureToResultMs * 10) / 10,
      lens: source.label,
      aspect: source.aspect,
    });
  }, STATUS_INTERVAL_MS);
}

// ---------- screen ----------

async function keepAwake() {
  try {
    const nav = navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> } };
    wakeLock = (await nav.wakeLock?.request('screen')) ?? null;
  } catch {
    // Not supported or denied; the screen may dim.
  }
}

function render() {
  const w = Math.round(canvas.clientWidth * devicePixelRatio);
  const h = Math.round(canvas.clientHeight * devicePixelRatio);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.clearRect(0, 0, w, h);
  const recent = lastFrame && performance.now() - lastFrame.t < 500 ? lastFrame : null;
  if (recent) drawSkeleton(ctx, recent, w, h);

  const hint = framingHint(recent);
  frameState.textContent = hint ? FRAMING_TEXT[hint] : 'In frame ✓';
  frameState.className = `state ${hint ? 'bad' : 'ok'}`;
  if (source) {
    $('perf').textContent =
      `${source.fps} fps · ${source.captureToResultMs.toFixed(0)} ms processing · ${source.delegate}`;
  }
  requestAnimationFrame(render);
}

// ---------- wiring ----------

if (!room) {
  $('no-room').hidden = false;
  $('setup').hidden = true;
} else {
  $('start').addEventListener('click', async () => {
    $('error').hidden = true;
    try {
      await startCamera(savedLens());
      $('setup').hidden = true;
      $('live').hidden = false;
      void keepAwake();
      connect();
      requestAnimationFrame(render);
    } catch (err) {
      showError(describeCameraError(err));
      $('start').textContent = 'Retry';
    }
  });
}

lensSel.addEventListener('change', async () => {
  saveLens(lensSel.value);
  try {
    await startCamera(lensSel.value);
  } catch (err) {
    showError(describeCameraError(err));
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && source) void keepAwake();
});

window.addEventListener('pagehide', () => {
  clearInterval(statusTimer);
  void wakeLock?.release();
  link?.close();
  source?.stop();
});
