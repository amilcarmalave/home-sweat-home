import { KeyboardController } from '../input/keyboard';
import type { Controller, ControllerState } from '../input/types';
import { computeCalibration, type Calibration } from '../tracking/calibration';
import type { DetectorConfig } from '../tracking/config';
import { PoseActionDetector } from '../tracking/detector';
import type { PoseFrame } from '../tracking/pose';
import { describeCameraError, startPoseSource, type PoseSource } from '../tracking/poseSource';
import { LANE_SNAP, MOVE_LABELS, serializeRecording, type MoveLabel, type Recording } from '../tracking/recording';
import { drawSkeleton } from './overlay';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const video = $<HTMLVideoElement>('video');
const canvas = $<HTMLCanvasElement>('overlay');
const ctx = canvas.getContext('2d')!;
const startCard = $('start');
const loading = $('loading');
const errorBox = $('error');
const countdownEl = $('countdown');
const calibrateBtn = $<HTMLButtonElement>('calibrate-btn');
const calibMsg = $('calib-msg');
const diveMode = $<HTMLSelectElement>('dive-mode');
const recLabel = $<HTMLSelectElement>('rec-label');
const recNote = $<HTMLInputElement>('rec-note');
const recBtn = $<HTMLButtonElement>('rec-btn');
const recMsg = $('rec-msg');
const movesPanel = $('moves');
const eventLog = $('event-log');

const CALIBRATION_COUNTDOWN_S = 3;
const CALIBRATION_MS = 5000;
const LATENCY_GOOD_MS = 120;
const LATENCY_OK_MS = 180;

let source: PoseSource | null = null;
let controller: Controller | null = null;
let calibration: Calibration | null = null;
let lastFrame: PoseFrame | null = null;
let calibFrames: PoseFrame[] | null = null;
let recFrames: PoseFrame[] | null = null;
let lastSeenCaptureT = 0;
const latencies: { t: number; ms: number }[] = [];
const log: string[] = [];

for (const label of MOVE_LABELS) recLabel.add(new Option(label, label));

// ---------- camera ----------

async function startCamera() {
  errorBox.hidden = true;
  startCard.hidden = true;
  loading.hidden = false;
  try {
    source = await startPoseSource({ video, onFrame });
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    calibrateBtn.disabled = false;
    calibMsg.textContent = `Body tracking running (${source.delegate}). Step back and press Calibrate.`;
  } catch (err) {
    const { title, detail } = describeCameraError(err);
    $('error-title').textContent = title;
    $('error-detail').textContent = detail;
    errorBox.hidden = false;
    $('start-btn').hidden = true;
    startCard.hidden = false;
  } finally {
    loading.hidden = true;
  }
}

function onFrame(f: PoseFrame) {
  lastFrame = f;
  calibFrames?.push(f);
  recFrames?.push(f);
  if (controller instanceof PoseActionDetector) controller.update(f);
}

// ---------- calibration ----------

async function calibrate() {
  calibrateBtn.disabled = true;
  countdownEl.hidden = false;
  for (let s = CALIBRATION_COUNTDOWN_S; s > 0; s--) {
    countdownEl.textContent = `Get in position… ${s}`;
    await sleep(1000);
  }
  countdownEl.textContent = 'Hold still';
  calibFrames = [];
  await sleep(CALIBRATION_MS);
  const frames = calibFrames;
  calibFrames = null;
  countdownEl.hidden = true;
  calibrateBtn.disabled = false;

  const r = computeCalibration(frames);
  if (!r.ok) {
    calibMsg.textContent = {
      'body-not-visible': 'Step back until your head and feet are both in view.',
      moving: 'Hold still during calibration.',
      'not-enough-frames': 'Camera too slow — try again.',
    }[r.reason];
    return;
  }
  calibration = r.calibration;
  calibMsg.textContent = 'Calibrated. Try every move!';
  recBtn.disabled = false;
  recMsg.textContent = 'Pick a move, press Record, do it a few times, then stop.';
  useDetector();
}

function useDetector() {
  if (!calibration) return;
  controller?.dispose();
  const cfg: Partial<DetectorConfig> = { diveMode: diveMode.value as DetectorConfig['diveMode'] };
  controller = new PoseActionDetector(calibration, cfg);
}

// ---------- recording ----------

function toggleRecording() {
  if (!recFrames) {
    recFrames = [];
    recBtn.textContent = 'Stop & download';
    recMsg.textContent = 'Recording…';
    return;
  }
  const frames = recFrames;
  recFrames = null;
  recBtn.textContent = 'Record';
  if (!calibration || frames.length === 0) {
    recMsg.textContent = 'Nothing recorded — is the camera seeing you?';
    return;
  }
  const label = recLabel.value as MoveLabel;
  const durationS = (frames.at(-1)!.t - frames[0].t) / 1000;
  const rec: Recording = {
    version: 1,
    label,
    ...(recNote.value.trim() ? { note: recNote.value.trim() } : {}),
    fps: Math.round(frames.length / Math.max(durationS, 1e-3)),
    calibration,
    frames,
  };
  download(`hsh-${label}-${stamp()}.json`, serializeRecording(rec));
  recMsg.textContent = `Saved ${frames.length} frames. Put the file in tests/fixtures/recordings/.`;
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function stamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

// ---------- render loop ----------

function frame() {
  const now = performance.now();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (lastFrame && now - lastFrame.t < 500) drawSkeleton(ctx, lastFrame, canvas.width, canvas.height);

  if (controller) {
    const state = controller.poll(now);
    if (controller instanceof PoseActionDetector && controller.lastCaptureT !== lastSeenCaptureT) {
      lastSeenCaptureT = controller.lastCaptureT;
      latencies.push({ t: now, ms: now - lastSeenCaptureT });
    }
    renderState(state, now);
  }
  renderPerf(now);
  requestAnimationFrame(frame);
}

function renderState(s: ControllerState, now: number) {
  $('lane-dot').style.left = `${50 + s.laneX * 50}%`;
  const lane = s.laneX <= -LANE_SNAP ? -1 : s.laneX >= LANE_SNAP ? 1 : 0;
  document.querySelectorAll<HTMLElement>('[data-lane]').forEach((el) => {
    el.classList.toggle('active', Number(el.dataset.lane) === lane);
  });
  $('chip-tracked').classList.toggle('on', s.tracked);
  $('chip-crouch').classList.toggle('on', s.crouch);
  $('chip-dive').classList.toggle('on', s.dive);
  $('chip-arms').classList.toggle('on', s.armsUp);
  $<HTMLMeterElement>('pace').value = s.runPace;

  for (const e of s.events) {
    const name = e.type === 'jump' ? (e.big ? 'BIG JUMP' : 'JUMP') : 'DIVE';
    log.unshift(`${(now / 1000).toFixed(2)}s  ${name}`);
    log.length = Math.min(log.length, 10);
    movesPanel.classList.remove('flash');
    void movesPanel.offsetWidth; // restart the animation
    movesPanel.classList.add('flash');
  }
  if (s.events.length) eventLog.replaceChildren(...log.map((l) => Object.assign(document.createElement('li'), { textContent: l })));
}

function renderPerf(now: number) {
  while (latencies.length && now - latencies[0].t > 1000) latencies.shift();
  if (!source) return;
  $('stat-fps').textContent = `${source.fps} fps`;
  $('stat-infer').textContent = `${source.inferenceMs.toFixed(1)} ms (${source.delegate})`;
  const el = $('stat-latency');
  if (!latencies.length) {
    el.textContent = '–';
    el.className = '';
    return;
  }
  const sorted = latencies.map((l) => l.ms).sort((a, b) => a - b);
  const median = sorted[sorted.length >> 1];
  el.textContent = `${Math.round(median)} ms`;
  el.className = median <= LATENCY_GOOD_MS ? 'good' : median <= LATENCY_OK_MS ? 'ok' : 'bad';
}

// ---------- wiring ----------

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

$('start-btn').addEventListener('click', startCamera);
$('retry-btn').addEventListener('click', startCamera);
calibrateBtn.addEventListener('click', calibrate);
diveMode.addEventListener('change', useDetector);
recBtn.addEventListener('click', toggleRecording);
$('keyboard-link').addEventListener('click', (e) => {
  e.preventDefault();
  source?.stop();
  controller?.dispose();
  controller = new KeyboardController(window);
  window.addEventListener('keydown', (k) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k.code)) k.preventDefault();
  });
  startCard.hidden = true;
  calibMsg.textContent = 'Keyboard mode: ←/→ lanes, Space jump, B big jump, ↓ crouch, Z dive, A arms up, R run.';
});

requestAnimationFrame(frame);
