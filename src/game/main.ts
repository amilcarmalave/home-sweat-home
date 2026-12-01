import { Vector3 } from 'three';
import { ActionHub, type ActionFrame } from '../input/actions';
import { KeyboardActions } from '../input/keyboardActions';
import { ArmButtons, TouchActions } from '../input/touchActions';
import type { RunnerLook } from './art';
import type { Prompt } from './boss';
import { Music } from './music';
import { preloadModels } from './assets';
import { dealPlace, patternStage } from './dealer';
import { SESSIONS, type SessionDef } from './session';
import { RADIO_POOLS, SPEAKER, storyStage } from './story';
import type { Pose, RadioLine } from './content';
import { RunnerSim, TUNE, type GameEvent, type WordTone } from './sim';
import { sfx } from './sfx';
import { World } from './world';
import { setupCameraPlay } from './cameraPlay';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const canvas = $<HTMLCanvasElement>('gl');
const play = $('play');
const hud = $('hud');
const dev = $('dev');
const params = new URLSearchParams(location.search);

// ---------- input: one hub, many adapters ----------
const hub = new ActionHub().add(new KeyboardActions(window)).add(new TouchActions(play));
// Touch: on-screen buttons for the arm moves (shield, punch, arms out).
const armButtons = document.getElementById('armButtons')!;
hub.add(new ArmButtons(armButtons.querySelectorAll<HTMLElement>('button')));
armButtons.hidden = !matchMedia('(pointer: coarse)').matches;
// Body play: the phone camera (or this device's) joins the hub as source 'camera'
// once the player picks it and has calibrated.
setupCameraPlay(hub);

// ---------- state ----------
type Screen = 'start' | 'play' | 'paused' | 'over' | 'finished';
type Mode = 'endless' | 'story' | SessionDef['id'];
const makeSim = (m: Mode, start = 0) => {
  // Debug / practice: ?pattern=<section id> runs just that pattern, then the next place.
  const one = params.get('pattern');
  if (one) {
    const st = patternStage(one);
    if (st) return new RunnerSim({ director: (n) => (n === 0 ? st : dealPlace(n, runSeed)) });
  }
  if (m === 'story') return new RunnerSim({ director: storyStage, forgiving: true, startStage: start });
  return m === 'endless' ? new RunnerSim({ director: (n) => dealPlace(n, runSeed), startStage: start }) : new RunnerSim({ stages: SESSIONS[m].stages, startStage: start });
};
let runSeed = (Math.random() * 1e6) | 0;
let screen: Screen = 'start';
let look: RunnerLook = 'man';
try {
  look = (localStorage.getItem('hsh.look') as RunnerLook | null) ?? 'man';
} catch {
  /* private mode */
}
const startStage = Number(params.get('stage')) || 0;
const pm = params.get('session');
let mode: Mode = pm === 'full' || pm === 'quick' || pm === 'story' ? pm : 'endless';
let sim = makeSim(mode, startStage);
const world = new World(canvas, look);
const music = new Music();
let devOn = import.meta.env.DEV || params.has('dev');
dev.hidden = !devOn;
let lastFrame: ActionFrame = hub.poll(performance.now());
let fps = 60;
/** The input the player used last: hints name only its controls. */
type InputKind = 'keyboard' | 'touch' | 'camera';
let inputKind: InputKind = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard';
type Control = 'jump' | 'arms' | 'boost' | 'crouch' | 'out' | 'shield' | 'punch' | 'sprint';
const CONTROLS: Record<InputKind, Record<Control, string>> = {
  keyboard: { jump: 'Space', arms: 'Shift', boost: 'Shift', crouch: 'S', out: 'Q', shield: 'E', punch: 'F', sprint: 'R' },
  touch: { jump: 'Swipe up', arms: 'Tap', boost: 'Tap', crouch: 'Swipe down', out: 'Hold WINGS', shield: 'Hold SHIELD', punch: 'Tap PUNCH', sprint: 'Tap fast' },
  camera: { jump: 'Jump', arms: 'Arms up', boost: 'Arms up', crouch: 'Crouch', out: 'Arms out', shield: 'Forearms up', punch: 'Punch', sprint: 'Run hard' },
};
const control = (a: Control) => CONTROLS[inputKind][a];
function noteInput(f: ActionFrame) {
  const src = f.events[f.events.length - 1]?.source;
  if (!src) return;
  const kind: InputKind = src === 'keyboard' ? 'keyboard' : src === 'touch' ? 'touch' : 'camera';
  if (kind !== inputKind) {
    inputKind = kind;
    $('boostHint').textContent = control('boost').toUpperCase();
  }
}
/** Phone vibration, only once the page may (after the player has tapped or pressed something). */
function buzz(pattern: number | number[]) {
  try {
    if ((navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive) navigator.vibrate?.(pattern);
  } catch {
    /* not supported */
  }
}
/** Set by a stage transition, so the "SHRUNK!" / "FULL SIZE!" words show only after one. */
let afterTransition = false;
/** Slow motion: scale and seconds left (real time). */
let slow = { scale: 1, left: 0 };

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
  $('finishScreen').hidden = next !== 'finished';
  $('overScreen').hidden = next !== 'over';
  hud.hidden = next === 'start';
  music.setPaused(next === 'paused' || next === 'start');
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

function startRun(m: Mode = mode) {
  sfx.unlock();
  music.unlock();
  mode = m;
  runSeed = (Math.random() * 1e6) | 0;
  sim = makeSim(m, startStage);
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

$('startBtn').addEventListener('click', () => startRun('endless'));
$('storyBtn').addEventListener('click', () => startRun('story'));
$('keepBtn').addEventListener('click', () => {
  sim.keepGoing();
  hub.poll(performance.now());
  show('play');
});
$('endBtn').addEventListener('click', () => finishRun(Math.round(sim.score)));
$('fullBtn').addEventListener('click', () => startRun('full'));
$('againBtn').addEventListener('click', () => startRun());
$('resumeBtn').addEventListener('click', resume);
$('restartBtn').addEventListener('click', () => startRun());
$('endRunBtn').addEventListener('click', () => finishRun(Math.round(sim.score)));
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
    if (screen === 'start') startRun('story');
    else if (screen === 'finished') startRun();
    else if (screen === 'paused') resume();
  } else if (e.code === 'Backquote') {
    devOn = !devOn;
    dev.hidden = !devOn;
  } else if (e.code === 'KeyM') {
    music.toggleMute();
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
  chaser: $('chaser'),
  chaserName: $('chaserName'),
  chaserFill: $('chaserFill'),
  dangerFlash: $('dangerFlash'),
  specials: $('specials'),
  score: $('score'),
  mult: $('mult'),
  combo: $('combo'),
  boost: $('boost'),
  boostFill: $('boostFill'),
  countdown: $('countdown'),
  callouts: $('callouts'),
  hitFlash: $('hitFlash'),
  beamFlash: $('beamFlash'),
  doorWipe: $('doorWipe'),
  word: $('word'),
  banner: $('banner'),
  prompt: $('prompt'),
  bubbles: $('bubbles'),
  bossbar: $('bossbar'),
  bossName: $('bossName'),
  bossHp: $('bossHp'),
  lines: $<HTMLCanvasElement>('lines'),
};

function stageCard() {
  const s = sim.stage;
  $('stageCardKicker').textContent = s.kicker ?? (s.setting === 'outdoor' ? 'Outdoors · full size · visitors' : 'Indoors · tiny · ads everywhere');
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

// ---------- the Agency radio ----------
const radioQueue: RadioLine[] = [];
const announced = new Set<number>();
let radioUntil = 0;
let radioLast = 0;
function say(lines: RadioLine[] | undefined, urgent = false) {
  if (!lines?.length || mode !== 'story') return;
  if (urgent) radioQueue.length = 0;
  radioQueue.push(...lines);
}
/** One line from a pool, at most every few seconds (so the agents don't natter). */
function react(pool: keyof typeof RADIO_POOLS, gap = 6) {
  if (mode !== 'story' || radioQueue.length || performance.now() - radioLast < gap * 1000) return;
  const p = RADIO_POOLS[pool];
  say([p[Math.floor(Math.random() * p.length)]]);
}
function renderRadio(now: number) {
  const box = $('radio');
  if (now < radioUntil || screen !== 'play') return;
  const next = radioQueue.shift();
  if (!next) {
    box.hidden = true;
    return;
  }
  const sp = SPEAKER[next.who];
  $('radioFace').textContent = sp.initial;
  ($('radioFace') as HTMLElement).style.background = sp.color;
  $('radioWho').textContent = sp.name;
  $('radioText').textContent = next.text;
  box.hidden = false;
  box.style.animation = 'none';
  void box.offsetWidth;
  box.style.animation = '';
  radioUntil = now + Math.max(2200, 900 + next.text.length * 55);
  radioLast = now;
  sfx.radio();
}

/** Big pop-up word in the middle of the screen. */
let wordTimer = 0;
function bigWord(text: string, tone: WordTone) {
  el.word.textContent = text;
  el.word.className = `word ${tone}`;
  void el.word.offsetWidth;
  el.word.classList.add('pop');
  window.clearTimeout(wordTimer);
  wordTimer = window.setTimeout(() => (el.word.className = 'word'), tone === 'boss' ? 1600 : 900);
}

let bannerTimer = 0;
function banner(text: string) {
  el.banner.textContent = text;
  el.banner.hidden = false;
  el.banner.classList.remove('in');
  void el.banner.offsetWidth;
  el.banner.classList.add('in');
  window.clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => (el.banner.hidden = true), 2200);
}

const bubbleEls = new Map<number, HTMLDivElement>();
function renderBubbles() {
  const seen = new Set<number>();
  for (const b of screen === 'play' ? world.bubbles(sim) : []) {
    seen.add(b.id);
    let e = bubbleEls.get(b.id);
    if (!e) {
      e = document.createElement('div');
      e.className = `bubble${b.boss ? ' boss' : ''}`;
      el.bubbles.appendChild(e);
      bubbleEls.set(b.id, e);
    }
    if (e.textContent !== b.text) e.textContent = b.text;
    e.style.left = `${b.x}%`;
    e.style.top = `${b.y}%`;
  }
  for (const [id, e] of bubbleEls) {
    if (!seen.has(id)) {
      e.remove();
      bubbleEls.delete(id);
    }
  }
}

const POSE_PROMPT: Record<Pose, Prompt> = {
  up: { action: 'arms', text: 'Arms up: fit the shape!' },
  out: { action: 'out', text: 'Arms out: fit the shape!' },
  shield: { action: 'shield', text: 'Shield up: fit the shape!' },
  crouch: { action: 'crouch', text: 'Crouch: fit the shape!' },
};
const MOVE_PROMPT: Record<string, Prompt> = {
  L: { action: null, text: '◀ Step left on the beat' },
  R: { action: null, text: 'Step right on the beat ▶' },
  J: { action: 'jump', text: 'on the beat' },
  C: { action: 'crouch', text: 'on the beat' },
  P: { action: 'punch', text: 'on the beat' },
  U: { action: 'arms', text: 'on the beat' },
  O: { action: 'out', text: 'on the beat' },
  S: { action: 'shield', text: 'on the beat' },
};
const MIMIC_PROMPT: Record<string, Prompt> = {
  out: { action: 'out', text: 'Copy it: arms out to fly!' },
  punch: { action: 'punch', text: 'Copy it: throw a punch!' },
  up: { action: 'arms', text: 'Copy it: power pose, arms up!' },
};
/** What to do right now: the most urgent move first. */
function currentPrompt(): Prompt | null {
  if (sim.phase !== 'running') return null;
  if (sim.mimic) return MIMIC_PROMPT[sim.mimic.need];
  // Falling from a height: arms out to glide.
  if (!sim.grounded && !sim.gliding && sim.vy < 0 && sim.y - sim.groundH > 2.5 && sim.power !== 'plane') return { action: 'out', text: 'Arms out: GLIDE!' };
  if (sim.gliding) return { action: 'out', text: 'Keep them out…' };
  if (sim.boss?.prompt && !sim.boss.done) return sim.boss.prompt;
  const gate = sim.gates.find((g) => !g.done && g.z > sim.d && g.z - sim.d < 40);
  if (gate) return POSE_PROMPT[gate.pose];
  if (sim.pursuit) return { action: 'sprint', text: sim.pursuit.gap < 7 ? 'SPRINT! It’s right behind you!' : 'Sprint: run in place hard!' };
  if (sim.lava) return { action: null, text: 'The floor is lava! Stay on the blue lane' };
  const dn = sim.dance;
  if (dn) {
    const mv = (dn.m.steps ?? '').slice(dn.idx).replace(/^\.+/, '')[0];
    if (mv) return MOVE_PROMPT[mv];
  }
  for (const m of sim.track.moments) {
    const gap = m.z - sim.d;
    if (gap > 45) break;
    if (gap > 0 && m.kind === 'choice') return { action: null, text: 'Answer with your feet: pick a lane' };
    if (gap > 0 && gap < 25 && m.kind === 'lava') return { action: null, text: 'Lava ahead! Watch for the blue lane' };
    if (gap > 0 && gap < 30 && m.kind === 'dance') return { action: null, text: 'Floor moves ahead: hit them on the beat' };
  }
  const ahead = [...sim.dyn, ...sim.track.obstacles.filter((o) => o.z < sim.d + 30)].filter((o) => !o.smashed && !o.hit && o.z > sim.d - 0.5);
  if (ahead.some((o) => o.def.shield && Math.abs(o.lane - sim.lane) <= 0 && o.z - sim.d < 30)) return { action: 'shield', text: 'Shield! Block it' };
  if (ahead.some((o) => o.def.punch && o.lane === sim.lane && o.z - sim.d < 18)) return { action: 'punch', text: 'Punch through!' };
  for (const o of sim.track.obstacles) {
    const gap = o.z - sim.d;
    if (gap > TUNE.poseRange) break;
    if (gap > -0.5 && o.def.pose && !o.posed && !o.hit) return { action: 'arms', text: o.def.pose.prompt };
  }
  return null;
}

function promptHtml(p: Prompt): string {
  if (!p.action) return p.text;
  const c = control(p.action);
  return inputKind === 'keyboard' ? `Press <kbd>${c}</kbd> ${p.text}` : `<b>${c.toUpperCase()}</b> ${p.text}`;
}

// Speed lines on boost / high speed.
const lctx = el.lines.getContext('2d')!;
const streaks = Array.from({ length: 70 }, () => ({ a: Math.random() * Math.PI * 2, r: Math.random(), v: 0.6 + Math.random() }));
function renderLines(dt: number) {
  const w = (el.lines.width = el.lines.clientWidth);
  const h = (el.lines.height = el.lines.clientHeight);
  const over = Math.max(0, sim.speed / sim.stage.baseSpeed - 1.05);
  const amt = screen === 'play' && sim.phase === 'running' ? Math.min(1, (sim.boosting ? 0.8 : 0) + over * 2.5) : 0;
  if (amt <= 0.01) return;
  const cx = w / 2;
  const cy = h * 0.42;
  const R = Math.hypot(w, h) * 0.6;
  lctx.lineCap = 'round';
  for (const s of streaks) {
    s.r += dt * s.v * (1.2 + amt);
    if (s.r > 1) {
      s.r = 0.25 + Math.random() * 0.2;
      s.a = Math.random() * Math.PI * 2;
    }
    const r0 = s.r * R;
    const r1 = r0 + R * 0.2 * amt;
    lctx.strokeStyle = `rgba(255,255,255,${Math.min(0.85, 0.75 * amt * (0.4 + s.r))})`;
    lctx.lineWidth = 2 + s.r * 4;
    lctx.beginPath();
    lctx.moveTo(cx + Math.cos(s.a) * r0, cy + Math.sin(s.a) * r0);
    lctx.lineTo(cx + Math.cos(s.a) * r1, cy + Math.sin(s.a) * r1);
    lctx.stroke();
  }
}

let lastSpecials = '';
function renderHud() {
  const s = sim.stage;
  el.prog.style.width = `${(sim.progress * 100).toFixed(1)}%`;
  el.stageName.textContent = s.name.toUpperCase();
  el.stageNum.textContent = sim.unlimited ? `#${sim.stageIndex + 1}` : `${sim.stageIndex + 1}/${sim.stages.length}`;
  el.sizeChip.textContent = s.sizeLabel;
  el.sizeChip.className = `chip sz ${s.setting === 'outdoor' ? 'out' : 'in'}`;
  const chasing = sim.chase > 0 || sim.caughtT > 0;
  const pu = sim.pursuit;
  el.chaser.hidden = !chasing && !pu;
  if (pu && !chasing) {
    el.chaserName.textContent = `${pu.m.who === 'cat' ? 'Mittens' : 'Runaway mower'}: sprint!`;
    el.chaserFill.style.width = `${Math.max(0, Math.min(1, 1 - (pu.gap - 1.2) / 20)) * 100}%`;
    el.chaser.classList.toggle('hot', pu.gap < 7);
  } else if (chasing) {
    el.chaserName.textContent = sim.caughtT > 0 ? `${sim.chaserName} got you!` : `${sim.chaserName} is on you: run clean!`;
    el.chaserFill.style.width = `${(sim.caughtT > 0 ? 1 : sim.chase) * 100}%`;
    el.chaser.classList.toggle('hot', sim.chase > 0.6);
  }
  el.dangerFlash.style.opacity = String(sim.caughtT > 0 ? 1 : sim.chase * 0.7);
  const sp = `${s.specialKind === 'parcel' ? '📦' : '🧦'} ${sim.specials}/${sim.specialsTotal}`;
  if (sp !== lastSpecials) {
    lastSpecials = sp;
    el.specials.textContent = sp;
  }
  el.score.textContent = Math.round(sim.score).toLocaleString();
  el.mult.textContent = `×${sim.mult.toFixed(1)}`;
  el.combo.textContent = sim.combo > 1 ? `combo ${sim.combo}` : '';
  el.boostFill.style.height = `${(sim.boost * 100).toFixed(1)}%`;
  el.boost.classList.toggle('ready', sim.boost >= 1 && !sim.boosting);
  el.boost.classList.toggle('on', sim.boosting);
  el.countdown.textContent = sim.phase === 'countdown' ? String(Math.ceil(TUNE.countdown - sim.phaseTime)) : '';
  el.hitFlash.style.opacity = String(world.hitAmount * 0.8);
  // White-out around each stage change, timed to the transition.
  const bt = world.beamTime;
  const tt = sim.transitionTime;
  // Doors (shrink, grow) dip to dark; rounding a corner is a quick white flash.
  let white = 0;
  if (sim.transition === 'walk') {
    if (sim.phase === 'beam' && bt >= 0) white = Math.max(0, Math.min(1, (bt - (tt - 0.5)) / 0.4));
    else if (sim.stageIndex > 0 && sim.phase === 'running' && sim.phaseTime < 0.5 && bt >= 0) white = 1 - sim.phaseTime / 0.5;
  }
  el.beamFlash.style.opacity = String(white);
  el.doorWipe.style.opacity = String(world.doorWipe);
  const prompt = currentPrompt();
  el.prompt.hidden = !prompt;
  if (prompt) {
    const html = promptHtml(prompt);
    if (el.prompt.innerHTML !== html) el.prompt.innerHTML = html;
  }
  const b = sim.boss;
  el.bossbar.hidden = !b || (b.done && !b.won);
  if (b) {
    el.bossName.textContent = b.name;
    el.bossHp.innerHTML = Array.from({ length: b.maxHp }, (_, i) => `<i class="${i < b.hp ? 'on' : ''}"></i>`).join('');
  }
  renderBubbles();
  const g = sim.goal;
  $('goal').hidden = !g;
  if (g) {
    $('goalLabel').textContent = g.label;
    $('goalCount').textContent = `${g.have}/${g.target}`;
    $('goal').classList.toggle('met', g.met);
  }
  const pw = $('power');
  pw.hidden = !sim.power;
  if (sim.power) {
    $('powerName').textContent = { umbrella: 'Big Umbrella · glide', cart: 'Cart ride · smash', magnet: 'Coupon magnet', suit: 'Agent suit · ×2, uncatchable', plane: 'Paper airplane', mallet: 'Agency mallet · arms up to bonk', gloves: 'Boxing gloves · punch anything' }[sim.power];
    $('powerFill').style.width = `${(sim.powerT / sim.powerMax) * 100}%`;
  }
  const warned = world.warnedLanes();
  // Neighbours to save ahead: a green marker over their lane (and the agents point them out).
  const saves = sim.track.obstacles.filter((o) => o.def.rescue && !o.smashed && o.z > sim.d && o.z - sim.d < 45);
  $('laneWarn').querySelectorAll('i').forEach((el2, i) => {
    const save = saves.some((o) => o.lane === i - 1);
    el2.classList.toggle('on', warned.includes(i - 1) && !save);
    el2.classList.toggle('save', save);
  });
  for (const o of saves) {
    if (announced.has(o.id) || o.z - sim.d > 40) continue;
    announced.add(o.id);
    const where = o.lane === sim.lane ? 'right in front of you' : o.lane < sim.lane ? 'on your left' : 'on your right';
    if (mode === 'story' && !radioQueue.length) say([{ who: Math.random() < 0.5 ? 'friday' : 'monday', text: `Neighbour in a beam, ${where}! Run through it.` }]);
  }
}

function renderDev(dt: number) {
  if (!devOn) return;
  fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
  const f = lastFrame;
  const log = sim.actionLog
    .slice(-6)
    .map((e) => `${e.action}·${e.source}`)
    .join(' ');
  const b = sim.boss as (typeof sim.boss & { state?: string; gap?: number }) | null;
  dev.textContent = [
    `fps ${fps.toFixed(0)}  screen ${screen}  phase ${sim.phase} ${sim.phaseTime.toFixed(1)}s  slow ${slow.left > 0 ? slow.scale : 1}`,
    `pace ×${sim.paceMult.toFixed(2)} (${(sim.runTime / 60).toFixed(1)} min)  stage ${sim.stage.id}  d ${sim.d.toFixed(1)}/${sim.track.length.toFixed(0)}  beat ${sim.beat.toFixed(1)}  v ${sim.speed.toFixed(1)} m/s  music ${music.intensity}${music.muted ? ' (muted)' : ''}`,
    `lane ${sim.lane}  x ${sim.x.toFixed(2)}  y ${sim.y.toFixed(2)}  vy ${sim.vy.toFixed(1)}  ${sim.grounded ? 'ground' : 'air'}${sim.groundH ? ` on ${sim.groundH}` : ''}`,
    `crouch ${sim.crouching ? sim.duckT.toFixed(2) : '-'}  held ${f.crouchHeld}  effort in ${f.effort.toFixed(2)} / ${sim.effort.toFixed(2)}`,
    `boost ${(sim.boost * 100).toFixed(0)}%${sim.boosting ? ` ON ${sim.boostT.toFixed(1)}s` : ''}  combo ${sim.combo} ×${sim.mult.toFixed(2)}  chase ${sim.chase.toFixed(2)}${sim.caughtT > 0 ? ' CAUGHT' : ''} caught ${sim.timesCaught}  inv ${sim.invulnT.toFixed(1)}`,
    `boss ${b ? `${b.name} hp ${b.hp} ${b.state ?? ''} gap ${b.gap?.toFixed(1) ?? '-'}` : sim.inBoss ? 'done' : `in ${(sim.track.bossStart - sim.d).toFixed(0)} m`}  close calls ${sim.closeCalls}`,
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
        world.sparkle(e.lane, e.z, e.y);
        break;
      case 'special':
        sfx.special();
        world.sparkle(e.lane, e.z, e.y, true);
        callout(`${e.name} <em>+${e.points}</em>`);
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
        world.stompBurst(sim);
        break;
      case 'stomp':
        if (sim.popped === 1) react('firstPop', 0);
        else if (sim.popped % 5 === 0) react('streak', 8);
        callout(`${e.label} <em>+${e.points}</em>`);
        sfx.stomp();
        world.stompBurst(sim);
        if (e.quip) {
          world.pop(e.lane ?? sim.lane, e.z ?? sim.d, e.y ?? 1.5);
          window.setTimeout(() => callout(`“${e.quip}”`, 'small', -8), 250);
        }
        break;
      case 'bonk':
        world.swing();
        if (e.hits) sfx.bonk();
        break;
      case 'reflect':
        world.pop(e.lane, e.z, 4);
        sfx.bossHit();
        break;
      case 'rescue':
        react('rescue', 8);
        sfx.special();
        callout(`Neighbour saved <em>+${e.points}</em>`);
        break;
      case 'abducted':
        react('abducted', 4);
        callout('Taken… the Agency will be in touch', 'bad');
        break;
      case 'pose':
        callout(`<em>+${e.points}</em>`);
        sfx.pose();
        break;
      case 'close':
        callout(`${e.label} <em>+${e.points}</em>`);
        sfx.close();
        break;
      case 'word':
        bigWord(e.text, e.tone);
        break;
      case 'slowmo':
        slow = { scale: e.scale, left: e.seconds };
        break;
      case 'section':
        banner(e.title);
        break;
      case 'sectionStart':
        say(sim.stage.chapter?.onSection?.[e.id.replace(/~.*$/, '')]);
        break;
      case 'choice':
        say(sim.stage.chapter?.choices?.[e.id]?.[e.pick + 1], true);
        if (e.label) sfx.bonus();
        break;
      case 'gate':
        if (e.ok) {
          sfx.pose();
          if (Math.random() < 0.4) say(sim.stage.chapter?.moments?.poseOk);
        } else say(sim.stage.chapter?.moments?.poseFail, true);
        break;
      case 'pursuit': {
        const ml = sim.stage.chapter?.moments;
        if (e.step === 'start') {
          say(ml?.chase, true);
          sfx.chaser();
        } else if (e.step === 'close') say(ml?.chaseClose, true);
        else if (e.step === 'escaped') {
          say(ml?.chaseEscaped, true);
          sfx.special();
        }
        break;
      }
      case 'lava':
        if (e.step === 'start') say(sim.stage.chapter?.moments?.lava, true);
        else if (e.step === 'burn') say(sim.stage.chapter?.moments?.lavaBurn, true);
        else if (e.step === 'end') say(sim.stage.chapter?.moments?.lavaDone);
        else sfx.close();
        break;
      case 'beatStep':
        if (e.ok) {
          callout(`${e.streak > 1 ? `ON BEAT ×${e.streak}` : 'ON BEAT'} <em>+${e.points}</em>`, 'small');
          sfx.pose();
          if (e.streak === 1 && (sim.dance?.hits ?? 0) <= 1) say(sim.stage.chapter?.moments?.dance);
        } else callout('MISSED', 'bad small');
        break;
      case 'danceEnd':
        say(sim.stage.chapter?.moments?.danceDone);
        callout(`Floor moves ${e.hits}/${e.total}`);
        break;
      case 'blocked':
        sfx.smash();
        world.pop(e.lane, e.z, e.y);
        callout(`BLOCKED <em>+${e.points}</em>`, 'small');
        if (Math.random() < 0.25) say(sim.stage.chapter?.moments?.blocked);
        break;
      case 'punch':
        world.punched();
        if (!e.hit) sfx.jump();
        else if (Math.random() < 0.2) say(sim.stage.chapter?.moments?.punch);
        break;
      case 'glide':
        if (e.on) {
          say(sim.stage.chapter?.moments?.glide);
          sfx.special();
        }
        break;
      case 'mimic':
        if (e.step === 'ask') say(sim.stage.chapter?.moments?.mimic, true);
        else if (e.step === 'done') sfx.special();
        break;
      case 'goal':
        callout(`${e.label}: done <em>+${e.points}</em>`);
        react('goal', 0);
        break;
      case 'bossStart': {
        say(sim.stage.chapter?.bossIntro, true);
        sfx.boss();
        const lb = $('letterbox');
        lb.hidden = false;
        lb.querySelectorAll('i').forEach((i) => {
          i.style.animation = 'none';
          void i.offsetWidth;
          i.style.animation = '';
        });
        window.setTimeout(() => (lb.hidden = true), 2900);
        banner(`BOSS · ${e.name}`);
        break;
      }
      case 'bossHit':
        sfx.bossHit();
        world.onHit();
        break;
      case 'bossEnd':
        if (e.won) say(sim.stage.chapter?.bossWin, true);
        if (e.won && sim.boss) {
          const reveal = { salesman: 'IT WAS ALIENS ALL ALONG', tv: 'THE TV WAS WATCHING YOU', jumbotron: 'A GRABBER WAS DRIVING', fridge: 'SOMETHING LIVED IN THE FRIDGE', bills: 'THE BILLS WERE ALIENS (OBVIOUSLY)' }[sim.boss.kind];
          window.setTimeout(() => bigWord(reveal, 'boss'), 1400);
        }
        if (e.won) {
          sfx.special();
          for (let i = 0; i < 5; i++) world.sparkle(i % 3 - 1, sim.d + 4 + i, 1.5 + (i % 2), true);
          callout('BOSS DOWN <em>bonus!</em>');
        }
        break;
      case 'hit':
        world.onHit();
        callout(`STUMBLE · ${e.label}`, 'bad');
        bigWord(`${e.chaser.toUpperCase()}!`, 'bad');
        sfx.hit();
        sfx.chaser();
        buzz(120);
        break;
      case 'caught':
        react('caught', 0);
        world.onHit();
        bigWord('CAUGHT!', 'bad');
        callout(`${e.chaser} · <em>−${e.penalty}</em> · combo lost`, 'bad');
        sfx.caught();
        buzz([80, 60, 160]);
        break;
      case 'released':
        bigWord('KEEP GOING!', 'good');
        break;
      case 'chaserGone':
        callout('Shook it off!', 'small');
        break;
      case 'power':
        react('power', 10);
        sfx.special();
        break;
      case 'jump':
        sfx.jump();
        break;
      case 'incoming':
        world.warnLane(e.lane);
        if (Math.abs(e.lane - sim.lane) <= 1) sfx.horn(sim.stage.setting === 'indoor');
        break;
      case 'land':
        world.onLand(sim, e.vy);
        if (e.vy < -9) sfx.land();
        break;
      case 'boostReady':
        callout(`BOOST READY · <em>${control('boost')}</em>`);
        sfx.ready();
        break;
      case 'boostStart':
        sfx.boost();
        break;
      case 'beam':
        say(sim.stage.chapter?.outro, true);
        afterTransition = true;
        world.onBeam();
        if (e.transition === 'shrink') {
          sfx.beam();
          bigWord('SHRINK RAY!', 'boss');
        } else if (e.transition === 'grow') {
          sfx.special();
          bigWord('OUT THE PET DOOR!', 'great');
        } else bigWord('ROUND THE CORNER', 'good');
        break;
      case 'stage':
        if (e.stage.chapter) window.setTimeout(() => say(e.stage.chapter?.intro, true), e.index > 0 ? 1200 : 2400);
        if (e.index > 0 && sim.phaseTime < 0.1 && afterTransition) {
          afterTransition = false;
          const via = sim.transition;
          window.setTimeout(() => {
            stageCard();
            if (via === 'shrink') bigWord('SHRUNK! 1/30', 'great');
            else if (via === 'grow') bigWord('FULL SIZE!', 'great');
          }, 200);
        }
        break;
      case 'runOver':
        window.setTimeout(() => {
          $('overTitle').textContent = `${sim.chaserName} got you`;
          $('overScore').textContent = Math.round(sim.score).toLocaleString();
          $('overDist').textContent = sim.distance >= 1000 ? `${(sim.distance / 1000).toFixed(2)} km` : `${Math.round(sim.distance)} m`;
          $('keepCost').textContent = `costs ${sim.keepGoingCost.toLocaleString()} points`;
          show('over');
        }, 300);
        break;
      case 'finish':
        finishRun(e.score);
        break;
    }
  }
}

function finishRun(score: number) {
  const key = `hsh.best.${mode}`;
  let prev = 0;
  try {
    prev = Number(localStorage.getItem(key) ?? 0);
    localStorage.setItem(key, String(Math.max(prev, score)));
  } catch {
    /* private mode */
  }
  const b = Math.max(prev, score);
  window.setTimeout(() => {
    $('finScore').textContent = score.toLocaleString();
    $('finBest').textContent = b.toLocaleString();
    $('finCoins').textContent = String(sim.coins);
    $('finCombo').textContent = String(sim.bestCombo);
    $('finClose').textContent = String(sim.closeCalls);
    $('finCaught').textContent = String(sim.timesCaught);
    const mins = Math.floor(sim.runTime / 60);
    $('finTime').textContent = `${mins}:${String(Math.floor(sim.runTime % 60)).padStart(2, '0')}`;
    $('finDist').textContent = sim.distance >= 1000 ? `${(sim.distance / 1000).toFixed(2)} km` : `${Math.round(sim.distance)} m`;
    $('finKicker').textContent = mode === 'story' ? `Story · ${sim.stageIndex + 1} chapters · ${sim.goalsMet} objectives · ${sim.popped} Grabbers popped · ${sim.rescued} neighbours saved` : mode === 'full' ? '20-minute challenge complete' : mode === 'endless' ? `Endless run · ${sim.stageIndex + 1} places` : 'Quick run complete';
    $('finTitle').textContent = mode === 'story' ? 'Agent, off duty.' : mode === 'full' ? 'Home, sweat, home.' : mode === 'endless' ? 'Run over' : 'You made it across the rug';
    $('finBosses').textContent = `${sim.bossesBeaten}`;
    show('finished');
  }, mode === 'endless' ? 0 : 1400);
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

let lastStrides = 0;
function footsteps() {
  const n = world.strides;
  if (n !== lastStrides && screen === 'play') sfx.step(sim.stage.setting === 'indoor');
  lastStrides = n;
}

function advance(dt: number, now: number) {
  footsteps();
  lastFrame = hub.poll(now);
  noteInput(lastFrame);
  const running = screen === 'play' || screen === 'finished' || screen === 'over';
  let simDt = dt;
  if (slow.left > 0) {
    slow.left -= dt;
    simDt = dt * slow.scale;
  }
  if (running) {
    sim.step(simDt, lastFrame);
    feedback(sim.drainEvents());
    if (screen === 'play') music.update(sim);
  }
  world.render(sim, simDt, !running);
  if (screen !== 'start') renderHud();
  renderRadio(performance.now());
  renderLines(simDt);
  renderDev(dt);
}
show('start');
$('boostHint').textContent = control('boost').toUpperCase();
// Load the CC0 models; the buttons wait (briefly) so the first place is built with them.
{
  const btns = ['storyBtn', 'startBtn', 'fullBtn'].map((id) => $<HTMLButtonElement>(id));
  const label = btns[0].querySelector('small');
  const was = label?.textContent ?? '';
  btns.forEach((b) => (b.disabled = true));
  const done = () => {
    btns.forEach((b) => (b.disabled = false));
    if (label) label.textContent = was;
    sim = makeSim(mode, startStage);
    world.resetStage();
  };
  const timeout = window.setTimeout(done, 12000);
  void preloadModels((n, total) => {
    if (label) label.textContent = `loading the neighbourhood… ${Math.round((n / total) * 100)}%`;
  }).then(() => {
    window.clearTimeout(timeout);
    done();
  });
}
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
  music,
  world,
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
