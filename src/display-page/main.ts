import QRCode from 'qrcode';
import type { ControllerState } from '../input/types';
import { describeLinkError, isFatalDisplayError } from '../link/errors';
import { FrameGate } from '../link/frameGate';
import { ClockSync } from '../link/clockSync';
import { hostDisplay, type DisplayLink } from '../link/peer';
import { decodeFrame, type Message } from '../link/protocol';
import { acceptConnection, cameraUrl, linkStatus, newRoomId } from '../link/room';
import { AutoCalibrator, type AutoCalState } from '../tracking/autoCalibrate';
import type { Calibration } from '../tracking/calibration';
import type { DetectorConfig } from '../tracking/config';
import { PoseActionDetector } from '../tracking/detector';
import { FRAMING_TEXT } from '../tracking/framing';
import { GUIDED_SCRIPT, GuideRunner } from '../tracking/guide';
import type { PoseFrame } from '../tracking/pose';
import { describeCameraError, startPoseSource, type PoseSource } from '../tracking/poseSource';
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
const PING_INTERVAL_MS = 1000;
const CALIBRATED_BANNER_MS = 2000;
const GUIDE_COUNTDOWN_MS = 3000;
const GUIDE_RESULT_MS = 8000;

type Source = 'phone' | 'local';

// ---------- state ----------
let source: Source = 'phone';
let link: DisplayLink | null = null;
let activePhone: string | null = null;
let lastPhoneMsgAt: number | null = null;
let phoneStatus: Extract<Message, { type: 'status' }> | null = null;
let linkError: { title: string; detail: string } | null = null;
let pingTimer = 0;
let pingId = 0;
let clock = new ClockSync();
const gate = new FrameGate();

let local: PoseSource | null = null;
let localError: { title: string; detail: string } | null = null;

const autoCal = new AutoCalibrator();
let calState: AutoCalState = { status: 'framing', hint: 'no-body', progress: 0 };
let calibration: Calibration | null = null;
let calibratedAt = 0;
let detector: PoseActionDetector | null = null;
let lastFrame: PoseFrame | null = null;
let recFrames: PoseFrame[] | null = null;
let lastSeenCaptureT = 0;
let lastTracked = true;
const latencies: { t: number; ms: number }[] = [];
const log: string[] = [];

// guided session
let guide: GuideRunner | null = null;
let guideFrames: PoseFrame[] = [];
let guideStartAt = 0; // when the first step starts (after the countdown)
let lastCountdown = -1;
let guideResult: { text: string; sub: string; until: number } | null = null;

for (const label of MOVE_LABELS) recLabel.add(new Option(label, label));

// ---------- frames (from phone or local camera) ----------

function onFrame(f: PoseFrame) {
  lastFrame = f;
  if (!calibration) {
    calState = autoCal.push(f);
    if (calState.status === 'done' && calState.calibration) setCalibration(calState.calibration);
  }
  detector?.update(f);
  recFrames?.push(f);
  if (guide) guideFrames.push(f);
}

function onNoPose() {
  lastFrame = null;
  if (!calibration) calState = autoCal.push(null);
}

function setCalibration(cal: Calibration) {
  calibration = cal;
  calibratedAt = performance.now();
  beep();
  recBtn.disabled = false;
  recMsg.textContent = 'Pick a move, press Record, do it a few times, then stop.';
  makeDetector();
}

function makeDetector() {
  if (!calibration) return;
  detector = new PoseActionDetector(calibration, { diveMode: diveMode.value as DetectorConfig['diveMode'] });
}

function recalibrate() {
  calibration = null;
  detector = null;
  autoCal.reset();
  calState = { status: 'framing', hint: 'no-body', progress: 0 };
  recBtn.disabled = true;
}

// ---------- phone source ----------

function startPhone() {
  const room = newRoomId();
  const url = cameraUrl(location.href, room);
  $('pair-url').textContent = url;
  void QRCode.toCanvas($<HTMLCanvasElement>('qr'), url, { width: 360, margin: 1 });
  linkError = null;

  link = hostDisplay(room, {
    onReady: () => {},
    onConnect: (id) => {
      const decision = acceptConnection(activePhone, linkStatus(activePhone !== null, lastPhoneMsgAt, performance.now()));
      if (decision === 'reject') {
        link?.reject(id);
        return;
      }
      if (decision === 'replace' && activePhone) link?.drop(activePhone);
      activePhone = id;
      link?.setActive(id);
      lastPhoneMsgAt = performance.now();
      linkError = null;
      // New phone page = new clock origin and maybe a new position: start fresh.
      clock = new ClockSync();
      gate.reset();
      phoneStatus = null;
      recalibrate();
      for (let i = 0; i < 3; i++) setTimeout(sendPing, i * 150);
    },
    onDisconnect: (id) => {
      if (id !== activePhone) return;
      activePhone = null;
      link?.setActive(null);
      lastPhoneMsgAt = null;
      phoneStatus = null;
    },
    onMessage: (m, from) => {
      if (from !== activePhone) return;
      lastPhoneMsgAt = performance.now();
      switch (m.type) {
        case 'frame':
          if (gate.accept(m.t, clock.offset !== null)) onFrame(decodeFrame(m, (t) => clock.toLocal(t)));
          break;
        case 'noPose':
          onNoPose();
          break;
        case 'pong':
          clock.addSample(m.t, m.remoteT, performance.now());
          break;
        case 'status':
          phoneStatus = m;
          break;
      }
    },
    onError: (e) => {
      // Only failures that stop pairing take over the screen; others recover on their own.
      if (isFatalDisplayError(e)) linkError = describeLinkError(e);
      else console.warn('pairing service:', e);
    },
    onConnError: (e, from) => console.warn('phone connection', from, e),
  });

  pingTimer = window.setInterval(sendPing, PING_INTERVAL_MS);
}

function sendPing() {
  link?.send({ type: 'ping', id: pingId++, t: performance.now() });
}

function stopPhone() {
  clearInterval(pingTimer);
  link?.close();
  link = null;
  activePhone = null;
  lastPhoneMsgAt = null;
  phoneStatus = null;
  linkError = null;
}

// ---------- local camera source ----------

async function startLocal() {
  localError = null;
  try {
    const started = await startPoseSource({ video, onFrame, onNoPose });
    if (source !== 'local') {
      started.stop(); // switched away while the camera was starting
      return;
    }
    local = started;
    video.hidden = false;
  } catch (err) {
    localError = describeCameraError(err);
  }
}

function stopLocal() {
  local?.stop();
  local = null;
  video.hidden = true;
}

async function setSource(next: Source) {
  source = next;
  sourceSel.value = next;
  stopPhone();
  stopLocal();
  recalibrate();
  lastFrame = null;
  if (next === 'phone') startPhone();
  else await startLocal();
}

// ---------- status line ----------

interface StatusView {
  text: string;
  sub?: string;
  error?: boolean;
  action?: { label: string; run: () => void };
  showPair?: boolean;
}

function computeStatus(now: number): StatusView {
  if (source === 'phone') {
    if (linkError) {
      return { text: linkError.title, sub: linkError.detail, error: true,
        action: { label: "Use this device's camera", run: () => void setSource('local') } };
    }
    const ls = linkStatus(activePhone !== null, lastPhoneMsgAt, now);
    if (ls === 'waiting') return { text: 'Scan the code with your phone', showPair: true };
    if (ls === 'stale') return { text: 'Phone disconnected', sub: 'Reopen the camera page on your phone', error: true };
  } else {
    if (localError) {
      return { text: localError.title, sub: localError.detail, error: true,
        action: { label: 'Retry', run: () => void setSource('local') } };
    }
    if (!local) return { text: 'Starting camera…' };
  }

  if (guideResult && now < guideResult.until) return { text: guideResult.text, sub: guideResult.sub };
  if (guide) return guideView(now);

  if (!calibration) {
    if (calState.status === 'framing') return { text: FRAMING_TEXT[calState.hint ?? 'no-body'] };
    return { text: 'Hold still…', sub: 'Calibrating' };
  }
  if (now - calibratedAt < CALIBRATED_BANNER_MS) return { text: 'Calibrated! Go!' };
  if (!lastTracked) return { text: "Can't see you", sub: 'Step back into view' };
  return { text: '' };
}

// ---------- guided session ----------

function toggleGuide() {
  if (guide) {
    guide = null;
    guideFrames = [];
    guideResult = { text: 'Guided session cancelled', sub: '', until: performance.now() + 2500 };
    return;
  }
  if (!calibration || !detector) {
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
  if (tick.started) beep(tick.step.expect && Object.keys(tick.step.expect).some((k) => k !== 'runState' && tick.step.expect![k as 'jump'] !== 0) ? 990 : 700, 140);
  guideProgress = 1 - tick.remainingMs / tick.step.durationMs;
  return {
    text: tick.step.prompt,
    sub: `Step ${tick.index + 1} of ${GUIDED_SCRIPT.length} · ${Math.ceil(tick.remainingMs / 1000)} s`,
  };
}

function finishGuide(now: number) {
  if (!guide || !calibration) return;
  const frames = guideFrames;
  const segments = guide.segments.slice();
  guide = null;
  guideFrames = [];
  const durationS = frames.length > 1 ? (frames.at(-1)!.t - frames[0].t) / 1000 : 1;
  const rec: Recording = {
    version: 1,
    label: 'guided',
    note: source === 'phone' ? `phone: ${phoneStatus?.lens ?? '?'}` : 'local camera',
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
  const calibrating = !calibration && calState.status === 'hold-still' && !s.error && !s.showPair;
  const guiding = !!guide && now >= guideStartAt;
  progressEl.hidden = !calibrating && !guiding;
  if (calibrating) progressBar.style.width = `${Math.round(calState.progress * 100)}%`;
  else if (guiding) progressBar.style.width = `${Math.round(guideProgress * 100)}%`;
}

// ---------- render loop ----------

function frameLoop() {
  const now = performance.now();
  drawStage(now);
  renderStatus(now);

  const stale = source === 'phone' && linkStatus(activePhone !== null, lastPhoneMsgAt, now) !== 'connected';
  if (detector && !stale) {
    const state = detector.poll(now);
    lastTracked = state.tracked;
    if (detector.lastCaptureT !== lastSeenCaptureT) {
      lastSeenCaptureT = detector.lastCaptureT;
      latencies.push({ t: now, ms: now - lastSeenCaptureT });
    }
    renderHud(state, now);
  } else if (detector) {
    renderHud({ ...detector.poll(now), events: [] }, now);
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
  if (!lastFrame || now - lastFrame.t > 500) return;

  const aspect = source === 'local'
    ? (video.videoWidth || 4) / (video.videoHeight || 3)
    : (phoneStatus?.aspect ?? 4 / 3);
  const bw = Math.min(w, h * aspect);
  const bh = bw / aspect;
  ctx.save();
  ctx.translate((w - bw) / 2, (h - bh) / 2);
  drawSkeleton(ctx, lastFrame, bw, bh);
  ctx.restore();
}

function renderHud(s: ControllerState, now: number) {
  $('lane-dot').style.left = `${50 + s.laneX * 50}%`;
  $('chip-crouch').classList.toggle('on', s.crouch);
  const run = $('chip-run');
  run.textContent = s.runState;
  run.dataset.state = s.runState;
  $('chip-arms').classList.toggle('on', s.armsUp);
  $<HTMLMeterElement>('pace').value = s.runPace;

  for (const e of s.events) {
    const name = e.type === 'jump' ? (e.big ? 'BIG JUMP!' : 'JUMP!') : 'DIVE!';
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
  if (source === 'phone') {
    $('stat-proc').textContent = phoneStatus ? `${phoneStatus.procMs.toFixed(1)} ms` : '–';
    $('stat-net').textContent = clock.rttMs !== null ? `${(clock.rttMs / 2).toFixed(1)} ms` : '–';
    $('stat-fps').textContent = phoneStatus ? `${phoneStatus.fps} fps` : '–';
    $('stat-lens').textContent = phoneStatus?.lens ?? '–';
  } else if (local) {
    $('stat-proc').textContent = `${local.inferenceMs.toFixed(1)} ms (${local.delegate})`;
    $('stat-net').textContent = '–';
    $('stat-fps').textContent = `${local.fps} fps`;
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
  if (!calibration || frames.length === 0) {
    recMsg.textContent = 'Nothing recorded — is the camera seeing you?';
    return;
  }
  const label = recLabel.value as MoveLabel;
  const durationS = (frames.at(-1)!.t - frames[0].t) / 1000;
  const note = [recNote.value.trim(), source === 'phone' ? `phone: ${phoneStatus?.lens ?? '?'}` : 'local camera']
    .filter(Boolean)
    .join(' · ');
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
sourceSel.addEventListener('change', () => void setSource(sourceSel.value as Source));
diveMode.addEventListener('change', makeDetector);
recBtn.addEventListener('click', toggleRecording);
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  if (e.code === 'KeyD') toggleDesk();
  else if (e.code === 'KeyC') recalibrate();
  else if (e.code === 'KeyG' || (e.code === 'Escape' && guide)) toggleGuide();
});

void setSource('phone');
requestAnimationFrame(frameLoop);
