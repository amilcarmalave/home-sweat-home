import { Vector3 } from 'three';
import { ActionHub, type ActionFrame } from '../input/actions';
import { KeyboardActions } from '../input/keyboardActions';
import { TouchActions } from '../input/touchActions';
import type { RunnerLook } from './art';
import { RunnerSim, TUNE, type GameEvent } from './sim';
import { sfx } from './sfx';
import { World } from './world';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const canvas = $<HTMLCanvasElement>('gl');
const play = $('play');
const hud = $('hud');
const dev = $('dev');

// ---------- input: one hub, many adapters ----------
const hub = new ActionHub().add(new KeyboardActions(window)).add(new TouchActions(play));
// The camera tracker slots in here later as a third adapter:
//   hub.add(new ControllerActionSource(new PoseActionDetector(...), 'camera'));

// ---------- state ----------
type Screen = 'start' | 'play' | 'paused' | 'failed' | 'finished';
let screen: Screen = 'start';
let look: RunnerLook = (localStorage.getItem('hsh.look') as RunnerLook | null) ?? 'man';
const seed = Number(new URLSearchParams(location.search).get('seed')) || ((Math.random() * 1e6) | 0);
let sim = new RunnerSim({ seed, startStage: Number(new URLSearchParams(location.search).get('stage')) || 0 });
const world = new World(canvas, look);
let devOn = import.meta.env.DEV || new URLSearchParams(location.search).has('dev');
dev.hidden = !devOn;
let lastFrame: ActionFrame = hub.poll(performance.now());
let fps = 60;

function best(): number {
  try {
    return Number(localStorage.getItem('hsh.best') ?? 0);
  } catch {
    return 0;
  }
}

// ---------- screens ----------
function show(next: Screen) {
  screen = next;
  $('startScreen').hidden = next !== 'start';
  $('pauseScreen').hidden = next !== 'paused';
  $('failScreen').hidden = next !== 'failed';
  $('finishScreen').hidden = next !== 'finished';
  hud.hidden = next === 'start';
}

function pickLook(l: RunnerLook) {
  look = l;
  try {
    localStorage.setItem('hsh.look', l);
  } catch {
    /* private mode */
  }
  document.querySelectorAll<HTMLButtonElement>('.who').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.look === l)));
  world.setLook(l);
}
document.querySelectorAll<HTMLButtonElement>('.who').forEach((b) => b.addEventListener('click', () => pickLook(b.dataset.look as RunnerLook)));
pickLook(look);

function startRun() {
  sfx.unlock();
  sim = new RunnerSim({ seed: (Math.random() * 1e6) | 0 });
  world.resetStage();
  show('play');
  stageCard();
}

function pause() {
  if (screen !== 'play') return;
  show('paused');
}

function resume() {
  if (screen !== 'paused') return;
  hub.poll(performance.now()); // drop inputs pressed while paused
  show('play');
}

function retry() {
  sim.retryStage();
  world.resetStage();
  show('play');
  stageCard();
}

$('startBtn').addEventListener('click', startRun);
$('againBtn').addEventListener('click', startRun);
$('resumeBtn').addEventListener('click', resume);
$('retryBtn').addEventListener('click', retry);
$('restartBtn').addEventListener('click', startRun);
$('pauseBtn').addEventListener('click', pause);
$('devBtn').addEventListener('click', () => {
  devOn = !devOn;
  dev.hidden = !devOn;
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (screen === 'play') pause();
    else if (screen === 'paused') resume();
  } else if (e.code === 'Enter') {
    if (screen === 'start' || screen === 'finished') startRun();
    else if (screen === 'paused') resume();
    else if (screen === 'failed') retry();
  } else if (e.code === 'Backquote') {
    devOn = !devOn;
    dev.hidden = !devOn;
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
window.addEventListener('blur', pause);

// ---------- HUD ----------
const el = {
  prog: $('prog'),
  stageName: $('stageName'),
  stageNum: $('stageNum'),
  sizeChip: $('sizeChip'),
  hearts: $('hearts'),
  score: $('score'),
  mult: $('mult'),
  combo: $('combo'),
  boost: $('boost'),
  boostFill: $('boostFill'),
  countdown: $('countdown'),
  callouts: $('callouts'),
  hitFlash: $('hitFlash'),
  beamFlash: $('beamFlash'),
};

function stageCard() {
  const s = sim.stage;
  $('stageCardKicker').textContent = s.setting === 'outdoor' ? 'Outdoors · full size · visitors' : 'Indoors · tiny · ads everywhere';
  $('stageCardName').textContent = s.name;
  const card = $('stageCard');
  card.hidden = false;
  card.style.animation = 'none';
  void card.offsetWidth;
  card.style.animation = '';
  window.setTimeout(() => (card.hidden = true), 2700);
}

function callout(html: string, cls = '', dx = 0) {
  // Above the runner's head, on screen.
  const vec = new Vector3(sim.x, sim.y + 2.3, -sim.d).project(world.camera);
  const c = document.createElement('div');
  c.className = `callout ${cls}`;
  c.innerHTML = html;
  c.style.left = `${((vec.x + 1) / 2) * 100 + dx}%`;
  c.style.top = `${((1 - vec.y) / 2) * 100}%`;
  el.callouts.appendChild(c);
  window.setTimeout(() => c.remove(), 950);
}

let lastHearts = -1;
function renderHud() {
  const s = sim.stage;
  el.prog.style.width = `${(sim.progress * 100).toFixed(1)}%`;
  el.stageName.textContent = s.name.toUpperCase();
  el.stageNum.textContent = `${sim.stageIndex + 1}/${sim.stages.length}`;
  el.sizeChip.textContent = s.sizeLabel;
  el.sizeChip.className = `chip sz ${s.setting === 'outdoor' ? 'out' : 'in'}`;
  if (lastHearts !== sim.hearts) {
    lastHearts = sim.hearts;
    el.hearts.innerHTML = Array.from({ length: TUNE.hearts }, (_, i) => `<span class="${i < sim.hearts ? '' : 'lost'}">❤️</span>`).join('');
  }
  el.score.textContent = Math.round(sim.score).toLocaleString();
  el.mult.textContent = `×${sim.mult.toFixed(1)}`;
  el.combo.textContent = sim.combo > 1 ? `combo ${sim.combo}` : '';
  el.boostFill.style.height = `${(sim.boost * 100).toFixed(1)}%`;
  el.boost.classList.toggle('ready', sim.boost >= 1 && !sim.boosting);
  el.boost.classList.toggle('on', sim.boosting);
  el.countdown.textContent = sim.phase === 'countdown' ? String(Math.ceil(TUNE.countdown - sim.phaseTime)) : '';
  el.hitFlash.style.opacity = String(world.hitAmount * 0.8);
  // Beam: white-out around the size switch.
  const bt = world.beamTime;
  let white = 0;
  if (sim.phase === 'beam' && bt >= 0) white = Math.max(0, Math.min(1, (bt - 3.0) / 1.0));
  else if (sim.stageIndex > 0 && sim.phase === 'running' && sim.phaseTime < 0.8 && bt >= 0) white = 1 - sim.phaseTime / 0.8;
  el.beamFlash.style.opacity = String(white);
}

function renderDev(dt: number) {
  if (!devOn) return;
  fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
  const f = lastFrame;
  const log = sim.actionLog
    .slice(-6)
    .map((e) => `${e.action}·${e.source}`)
    .join(' ');
  dev.textContent = [
    `fps ${fps.toFixed(0)}  screen ${screen}  phase ${sim.phase} ${sim.phaseTime.toFixed(1)}s`,
    `stage ${sim.stage.id}  d ${sim.d.toFixed(1)}/${sim.stage.length}  v ${sim.speed.toFixed(1)} m/s`,
    `lane ${sim.lane}  x ${sim.x.toFixed(2)}  y ${sim.y.toFixed(2)}  vy ${sim.vy.toFixed(1)}  ${sim.grounded ? 'ground' : 'air'}${sim.groundH ? ` on ${sim.groundH}` : ''}`,
    `crouch ${sim.crouching ? sim.duckT.toFixed(2) : '-'}  held ${f.crouchHeld}  effort in ${f.effort.toFixed(2)} / ${sim.effort.toFixed(2)}`,
    `boost ${(sim.boost * 100).toFixed(0)}%${sim.boosting ? ` ON ${sim.boostT.toFixed(1)}s` : ''}  combo ${sim.combo} ×${sim.mult.toFixed(2)}  ♥${sim.hearts}  inv ${sim.invulnT.toFixed(1)}`,
    `sources ${hub.sourceIds.join('+')}  lane abs ${f.lane ?? '-'}  tracked ${f.tracked}`,
    `actions ${log || '-'}`,
  ].join('\n');
}

// ---------- events → feedback ----------
function feedback(events: GameEvent[]) {
  for (const e of events) {
    switch (e.type) {
      case 'coin':
        sfx.coin(sim.combo);
        break;
      case 'clear':
        callout(`<em>+${e.points}</em>`, 'small', 6);
        break;
      case 'bonus':
        callout(`${e.label} <em>+${e.points}</em>`);
        sfx.bonus();
        break;
      case 'smash':
        callout(`${e.label} <em>+${e.points}</em>`);
        sfx.smash();
        break;
      case 'hit':
        world.onHit();
        callout(`OUCH · ${e.label} <em>−${TUNE.hitPenalty}</em>`, 'bad');
        sfx.hit();
        navigator.vibrate?.(120);
        break;
      case 'jump':
        sfx.jump();
        break;
      case 'boostReady':
        callout('BOOST READY · <em>Shift / tap</em>');
        sfx.ready();
        break;
      case 'boostStart':
        sfx.boost();
        break;
      case 'beam':
        world.onBeam();
        sfx.beam();
        callout('INCOMING SAUCER');
        break;
      case 'stage':
        if (e.index > 0) {
          window.setTimeout(() => {
            stageCard();
            callout('SHRUNK! <em>1/30 scale</em>');
          }, 200);
        }
        break;
      case 'fail':
        window.setTimeout(() => {
          $('failTitle').textContent = sim.stage.setting === 'outdoor' ? 'The porch traffic won this round' : 'Lost in the living room';
          show('failed');
        }, 900);
        break;
      case 'finish': {
        const b = Math.max(best(), e.score);
        try {
          localStorage.setItem('hsh.best', String(b));
        } catch {
          /* private mode */
        }
        window.setTimeout(() => {
          $('finScore').textContent = e.score.toLocaleString();
          $('finBest').textContent = b.toLocaleString();
          $('finCoins').textContent = String(sim.coins);
          $('finCombo').textContent = String(sim.bestCombo);
          show('finished');
        }, 1200);
        break;
      }
    }
  }
}

// ---------- loop ----------
function resize() {
  world.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  advance(dt, now);
  requestAnimationFrame(frame);
}

function advance(dt: number, now: number) {
  lastFrame = hub.poll(now);
  const running = screen === 'play' || screen === 'failed' || screen === 'finished';
  if (running) {
    sim.step(dt, lastFrame);
    feedback(sim.drainEvents());
  }
  world.render(sim, dt, !running);
  if (screen !== 'start') renderHud();
  renderDev(dt);
}
show('start');
requestAnimationFrame(frame);

// Handy in the console / for automated checks.
(window as unknown as { hsh: unknown }).hsh = {
  get sim() {
    return sim;
  },
  get screen() {
    return screen;
  },
  hub,
  /**
   * Debug: run `frames` frames of 1/60 s right now (works while the tab is
   * hidden). `each` runs before every frame, e.g. to dispatch key events.
   */
  step(frames: number, each?: () => void) {
    for (let i = 0; i < frames; i++) {
      each?.();
      advance(1 / 60, performance.now());
    }
  },
};
