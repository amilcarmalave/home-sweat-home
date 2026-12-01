import type { ActionHub } from '../input/actions';
import type { BodySession, BodySource } from '../body/bodySession';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/**
 * "Play with your body": pairs the phone camera (or uses this device's), waits
 * for auto-calibration, then adds the camera to the input hub as source
 * 'camera'. The camera code loads only when the player picks this.
 */
export function setupCameraPlay(hub: ActionHub): void {
  const screen = $('cameraScreen');
  const status = $('camStatus');
  const sub = $('camSub');
  const progress = $('camProgress');
  const progressBar = $('camProgressBar');
  const pair = $('camPair');
  const done = $<HTMLButtonElement>('camDone');
  const chip = $('camChip');

  let body: BodySession | null = null;
  let added = false;
  let raf = 0;

  async function use(source: BodySource) {
    if (!body) {
      const { BodySession } = await import('../body/bodySession');
      body = new BodySession({ video: $<HTMLVideoElement>('camVideo') });
      requestAnimationFrame(chipLoop);
    }
    await body.setSource(source);
    if (source === 'phone') {
      $('camUrl').textContent = body.pairUrl ?? '';
      await body.drawPairCode($<HTMLCanvasElement>('camQr'), 260);
    }
  }

  async function addToHub() {
    if (added || !body) return;
    const { ControllerActionSource } = await import('../input/controllerActions');
    hub.add(new ControllerActionSource(body, 'camera'));
    added = true;
  }

  function setupLoop() {
    if (!body || screen.hidden) return;
    const now = performance.now();
    const s = body.status(now);
    status.textContent = s.text || 'Ready!';
    status.classList.toggle('error', !!s.error);
    sub.textContent = s.sub ?? (body.ready ? 'Pick a mode — the camera stays on while you play.' : '');
    pair.hidden = !s.showPair;
    progress.hidden = s.progress === undefined;
    if (s.progress !== undefined) progressBar.style.width = `${Math.round(s.progress * 100)}%`;
    done.disabled = !body.ready;
    done.textContent = body.ready ? 'Ready — pick a mode' : 'Waiting for calibration…';
    if (body.ready) void addToHub();
    raf = requestAnimationFrame(setupLoop);
  }

  /** In-game reminder when the camera can't see the player or the phone dropped. */
  function chipLoop() {
    if (body && added) {
      const now = performance.now();
      const blocking = body.blockingStatus(now);
      const text = blocking?.text ?? (body.lastTracked ? '' : "Camera can't see you");
      chip.hidden = !text;
      chip.textContent = text;
      chip.classList.toggle('bad', !!text);
    }
    requestAnimationFrame(chipLoop);
  }

  function open() {
    screen.hidden = false;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(setupLoop);
    if (!body?.source) void use('phone');
  }

  function close() {
    screen.hidden = true;
    cancelAnimationFrame(raf);
  }

  $('cameraBtn').addEventListener('click', open);
  $('camLocal').addEventListener('click', () => void use('local'));
  $('camClose').addEventListener('click', close);
  done.addEventListener('click', close);
}
