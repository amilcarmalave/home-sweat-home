import { BodySession, type BodySource, type BodyStatus } from '../body/bodySession';
import type { ControllerState } from '../input/types';
import type { DetectorConfig } from '../tracking/config';
import { GUIDED_SCRIPT, GuideRunner } from '../tracking/guide';
import type { PoseFrame } from '../tracking/pose';
import { LANE_SNAP, MOVE_LABELS, replaySegments, serializeRecording, type MoveLabel, type Recording } from '../tracking/recording';
import { drawSkeleton } from './overlay';
import { beep } from './sound';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const video = $<HTMLVideoElement>('video');
const canvas = $<HTMLCanvasElement>('overlay');
const ctx = canvas.getContext('2d')!;
const statusEl = $('status');
const substatusEl = $('substatus');
const progressEl = $('progress');
const progressBar = $('progress-bar');
const actionBtn = $<HTMLButtonElement>('status-action');
const pairEl = $('pair');
const flashEl = $('flash');
const desk = $('desk');
const sourceSel = $<HTMLSelectElement>('source');
const diveMode = $<HTMLSelectElement>('dive-mode');
const recLabel = $<HTMLSelectElement>('rec-label');
const recNote = $<HTMLInputElement>('rec-note');
const recBtn = $<HTMLButtonElement>('rec-btn');
const recMsg = $('rec-msg');

const LATENCY_GOOD_MS = 120;
const LATENCY_OK_MS = 180;
const GUIDE_COUNTDOWN_MS = 3000;
const GUIDE_RESULT_MS = 8000;

// ---------- state ----------
let recFrames: PoseFrame[] | null = null;
let lastSeenCaptureT = 0;
const latencies: { t: number; ms: number }[] = [];
const log: string[] = [];

// guided session
let guide: GuideRunner | null = null;
let guideFrames: PoseFrame[] = [];
let guideStartAt = 0; // when the first step starts (after the countdown)
let lastCountdown = -1;
let guideResult: { text: string; sub: string; until: number } | null = null;

const body = new BodySession({
  video,
  diveMode: diveMode.value as DetectorConfig['diveMode'],
  onFrame: (f) => {
    recFrames?.push(f);
    if (guide) guideFrames.push(f);
  },
  onCalibrated: () => beep(),
});

for (const label of MOVE_LABELS) recLabel.add(new Option(label, label));

async function setSource(next: BodySource) {
  sourceSel.value = next;
  await body.setSource(next);
  if (next === 'phone') {
    $('pair-url').textContent = body.pairUrl ?? '';
    await body.drawPairCode($<HTMLCanvasElement>('qr'));
  }
}

function recalibrate() {
  body.recalibrate();
}

// ---------- status line ----------

interface StatusView {
  text: string;
  sub?: string;
  error?: boolean;
  action?: { label: string; run: () => void };
  showPair?: boolean;
}

function fromBody(s: BodyStatus): StatusView {
  const action =
    s.action === 'useLocal'
      ? { label: "Use this device's camera", run: () => void setSource('local') }
      : s.action === 'retryLocal'
        ? { label: 'Retry', run: () => void setSource('local') }
        : undefined;
  return { text: s.text, sub: s.sub, error: s.error, showPair: s.showPair, action };
}

function computeStatus(now: number): StatusView {
  const blocking = body.blockingStatus(now);
  if (blocking) return fromBody(blocking);
  if (guideResult && now < guideResult.until) return { text: guideResult.text, sub: guideResult.sub };
  if (guide) return guideView(now);
  return fromBody(body.calibrationStatus(now));
}

// ---------- guided session ----------

function toggleGuide() {
  if (guide) {
    guide = null;
    guideFrames = [];
    guideResult = { text: 'Guided session cancelled', sub: '', until: performance.now() + 2500 };
    return;
  }
  if (!body.ready) {
    guideResult = { text: 'Stand still in view first', sub: 'The guided session starts after calibration', until: performance.now() + 3000 };
    return;
  }
  guide = new GuideRunner(GUIDED_SCRIPT);
  guideFrames = [];
  guideStartAt = performance.now() + GUIDE_COUNTDOWN_MS;
  lastCountdown = -1;
  guideResult = null;
  desk.hidden = true;
}

let guideProgress = 0;
function guideView(now: number): StatusView {
  if (!guide) return { text: '' };
  if (now < guideStartAt) {
    const n = Math.ceil((guideStartAt - now) / 1000);
    if (n !== lastCountdown) {
      lastCountdown = n;
      beep(520, 120);
    }
    guideProgress = 0;
    return { text: `Get ready… ${n}`, sub: 'Stand in the middle. Follow the big words.' };
  }
  if (lastCountdown !== 0) {
    lastCountdown = 0;
    guide.start(guideStartAt);
  }
  const tick = guide.tick(now);
  if (tick.done) {
    finishGuide(now);
    return { text: 'Done!' };
  }
  if (tick.started) {
    const action = Object.entries(tick.step.expect ?? {}).some(([k, v]) => k !== 'runState' && v !== 0);
    beep(action ? 990 : 700, 140);
  }
  guideProgress = 1 - tick.remainingMs / tick.step.durationMs;
  return {
    text: tick.step.prompt,
    sub: `Step ${tick.index + 1} of ${GUIDED_SCRIPT.length} · ${Math.ceil(tick.remainingMs / 1000)} s`,
  };
}

function finishGuide(now: number) {
  const calibration = body.calibration;
  if (!guide || !calibration) return;
  const frames = guideFrames;
  const segments = guide.segments.slice();
  guide = null;
  guideFrames = [];
  const durationS = frames.length > 1 ? (frames.at(-1)!.t - frames[0].t) / 1000 : 1;
  const rec: Recording = {
    version: 1,
    label: 'guided',
    note: body.describeSource(),
    fps: Math.round(frames.length / Math.max(durationS, 1e-3)),
    calibration,
    frames,
    segments,
  };
  const results = replaySegments(rec, { diveMode: diveMode.value as DetectorConfig['diveMode'] });
  const passed = results.filter((r) => r.pass).length;
  download(`hsh-guided-${stamp()}.json`, serializeRecording(rec));
  beep(1180, 250);
  guideResult = {
    text: `Done! ${passed} of ${results.length} steps read correctly`,
    sub: 'The recording was downloaded — send it over for tuning.',
    until: now + GUIDE_RESULT_MS,
  };
}

let lastStatusKey = '';
function renderStatus(now: number) {
  const s = computeStatus(now);
  const key = JSON.stringify([s.text, s.sub, s.error, s.action?.label, s.showPair]);
  if (key !== lastStatusKey) {
    lastStatusKey = key;
    statusEl.textContent = s.text;
    statusEl.classList.toggle('error', !!s.error);
    substatusEl.textContent = s.sub ?? '';
    pairEl.hidden = !s.showPair;
    actionBtn.hidden = !s.action;
    if (s.action) {
      actionBtn.textContent = s.action.label;
      actionBtn.onclick = s.action.run;
    }
  }
  const cal = body.calibrationStatus(now);
  const calibrating = !body.calibration && cal.progress !== undefined && !s.error && !s.showPair && !guide;
  const guiding = !!guide && now >= guideStartAt;
  progressEl.hidden = !calibrating && !guiding;
  if (calibrating) progressBar.style.width = `${Math.round((cal.progress ?? 0) * 100)}%`;
  else if (guiding) progressBar.style.width = `${Math.round(guideProgress * 100)}%`;
  recBtn.disabled = !body.calibration && !recFrames;
}

// ---------- render loop ----------

function frameLoop() {
  const now = performance.now();
  drawStage(now);
  renderStatus(now);

  if (body.ready) {
    const state = body.poll(now);
    if (state.tracked && body.lastCaptureT !== lastSeenCaptureT) {
      lastSeenCaptureT = body.lastCaptureT;
      latencies.push({ t: now, ms: now - lastSeenCaptureT });
    }
    renderHud(state, now);
  }
  renderPerf(now);
  requestAnimationFrame(frameLoop);
}

function drawStage(now: number) {
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.clearRect(0, 0, w, h);
  const f = body.lastFrame;
  if (!f || now - f.t > 500) return;
  const aspect = body.aspect;
  const bw = Math.min(w, h * aspect);
  const bh = bw / aspect;
  ctx.save();
  ctx.translate((w - bw) / 2, (h - bh) / 2);
  drawSkeleton(ctx, f, bw, bh);
  ctx.restore();
}

function renderHud(s: ControllerState, now: number) {
  $('lane-dot').style.left = `${50 + s.laneX * 50}%`;
  $('chip-crouch').classList.toggle('on', s.crouch);
  const run = $('chip-run');
  run.textContent = s.runState;
  run.dataset.state = s.runState;
  const arms = s.armsUp ? 'arms up' : s.shield ? 'shield' : s.armsOut ? 'arms out' : 'arms';
  const armsChip = $('chip-arms');
  armsChip.textContent = arms;
  armsChip.classList.toggle('on', s.armsUp || s.shield || s.armsOut);
  $<HTMLMeterElement>('pace').value = s.runPace;

  for (const e of s.events) {
    const name = e.type === 'jump' ? (e.big ? 'BIG JUMP!' : 'JUMP!') : e.type === 'punch' ? 'PUNCH!' : 'DIVE!';
    log.unshift(`${(now / 1000).toFixed(2)}s  ${name}`);
    log.length = Math.min(log.length, 15);
    flashEl.hidden = true;
    void flashEl.offsetWidth; // restart the animation
    flashEl.textContent = name;
    flashEl.hidden = false;
  }
  if (s.events.length) {
    $('event-log').replaceChildren(...log.map((l) => Object.assign(document.createElement('li'), { textContent: l })));
  }
  const lane = s.laneX <= -LANE_SNAP ? -1 : s.laneX >= LANE_SNAP ? 1 : 0;
  $('lane-dot').dataset.lane = String(lane);
}

function renderPerf(now: number) {
  while (latencies.length && now - latencies[0].t > 1000) latencies.shift();
  const latEl = $('latency');
  const statLat = $('stat-latency');
  if (latencies.length) {
    const sorted = latencies.map((l) => l.ms).sort((a, b) => a - b);
    const median = Math.round(sorted[sorted.length >> 1]);
    const cls = median <= LATENCY_GOOD_MS ? 'good' : median <= LATENCY_OK_MS ? 'ok' : 'bad';
    latEl.textContent = statLat.textContent = `${median} ms`;
    latEl.className = `latency ${cls}`;
    statLat.className = cls;
  } else {
    latEl.textContent = statLat.textContent = '–';
    latEl.className = 'latency';
  }
  const ps = body.phoneStatus;
  if (body.source === 'phone') {
    $('stat-proc').textContent = ps ? `${ps.procMs.toFixed(1)} ms` : '–';
    $('stat-net').textContent = body.rttMs !== null ? `${(body.rttMs / 2).toFixed(1)} ms` : '–';
    $('stat-fps').textContent = ps ? `${ps.fps} fps` : '–';
    $('stat-lens').textContent = ps?.lens ?? '–';
  } else if (body.local) {
    $('stat-proc').textContent = `${body.local.inferenceMs.toFixed(1)} ms (${body.local.delegate})`;
    $('stat-net').textContent = '–';
    $('stat-fps').textContent = `${body.local.fps} fps`;
    $('stat-lens').textContent = 'this device';
  }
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
  const calibration = body.calibration;
  if (!calibration || frames.length === 0) {
    recMsg.textContent = 'Nothing recorded — is the camera seeing you?';
    return;
  }
  const label = recLabel.value as MoveLabel;
  const durationS = (frames.at(-1)!.t - frames[0].t) / 1000;
  const note = [recNote.value.trim(), body.describeSource()].filter(Boolean).join(' · ');
  const rec: Recording = {
    version: 1,
    label,
    note,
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

// ---------- wiring ----------

function toggleDesk() {
  desk.hidden = !desk.hidden;
}

$('desk-toggle').addEventListener('click', toggleDesk);
$('recalibrate').addEventListener('click', recalibrate);
$('guide-btn').addEventListener('click', toggleGuide);
sourceSel.addEventListener('change', () => void setSource(sourceSel.value as BodySource));
diveMode.addEventListener('change', () => body.setDiveMode(diveMode.value as DetectorConfig['diveMode']));
recBtn.addEventListener('click', toggleRecording);
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  if (e.code === 'KeyD') toggleDesk();
  else if (e.code === 'KeyC') recalibrate();
  else if (e.code === 'KeyG' || (e.code === 'Escape' && guide)) toggleGuide();
});

void setSource('phone');
requestAnimationFrame(frameLoop);
