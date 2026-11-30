import { placeObstacle, type BossKind, type KindId, type Lane } from './content';
import type { RunnerSim } from './sim';

/**
 * Mini bosses. Each runs in the stage's boss arena (a stretch with no placed
 * obstacles), talks to the sim through its public hooks, and never blocks the
 * stage from ending: if you don't beat it, it leaves at the end of the arena.
 */
/** An on-screen cue: what to do, and which move does it (the HUD names the control for the input in use). */
export interface Prompt {
  action: 'jump' | 'arms' | null;
  text: string;
}

export interface Boss {
  readonly kind: BossKind;
  readonly name: string;
  hp: number;
  readonly maxHp: number;
  done: boolean;
  won: boolean;
  /** Big HUD prompt while a window is open (e.g. Skip Intro). */
  prompt: Prompt | null;
  /** Speech bubble text, for the renderer. */
  say: string | null;
  update(sim: RunnerSim, dt: number): void;
  /** The boost action (arms up). True = the boss used it. */
  onBoost(sim: RunnerSim): boolean;
  /** Ground height the boss provides under the runner (cart roof). */
  supportAt?(sim: RunnerSim, prevY: number): number;
}

export function makeBoss(kind: BossKind, sim: RunnerSim): Boss {
  return kind === 'salesman' ? new SalesmanBoss(sim) : new SmartTvBoss(sim);
}

const LW = 2.1;
const lanes: Lane[] = [-1, 0, 1];
const otherLane = (l: Lane, r: number): Lane => {
  const o = lanes.filter((x) => x !== l);
  return o[Math.floor(r * o.length) % o.length];
};

/** The Salesman's Big Pitch: he tails you in a golf cart. Stomp his clipboard three times. */
export class SalesmanBoss implements Boss {
  readonly kind = 'salesman' as const;
  readonly name = "The Salesman's Big Pitch";
  hp = 3;
  readonly maxHp = 3;
  done = false;
  won = false;
  prompt: Prompt | null = null;
  say: string | null = null;
  /** Closing speed while easing into the player's jump, m/s. */
  private assist = 0;
  state: 'enter' | 'lead' | 'pitch' | 'slow' | 'zoom' | 'defeated' | 'gone' = 'enter';
  t = 0;
  /** Cart rear relative to the runner, m. */
  gap = -12;
  lane: Lane;
  x: number;
  /** Cart spin when defeated. */
  spin = 0;
  private dropAt = 0;
  private drops = 0;
  private bumped = false;
  static readonly cartLen = 2.6;
  static readonly clipTop = 0.95;

  constructor(sim: RunnerSim) {
    this.lane = otherLane(sim.lane, Math.random());
    this.x = this.lane * LW;
    sim.word('THE BIG PITCH', 'boss');
  }

  private go(s: SalesmanBoss['state']) {
    this.state = s;
    this.t = 0;
  }

  update(sim: RunnerSim, dt: number) {
    this.t += dt;
    const nearEnd = sim.d > sim.track.length - 45;
    if (nearEnd && !this.done) {
      this.done = true;
      this.say = "I'll be back with a better offer!";
      this.go('gone');
      sim.word("HE'LL BE BACK", 'bad');
      sim.emit({ type: 'bossEnd', won: false });
    }
    this.x += (this.lane * LW - this.x) * Math.min(1, dt * 3.2);
    switch (this.state) {
      case 'enter':
        this.say = 'Hey! HEY! Got a minute?';
        this.gap += (16 - this.gap) * Math.min(1, dt * 1.4);
        if (this.t > 2.2) this.go('lead');
        break;
      case 'lead':
        this.say = this.drops % 2 ? 'Gutters! Solar! Knives!' : 'Brochures for everyone!';
        this.gap += (16 - this.gap) * Math.min(1, dt * 2);
        // Drop a brochure stack every second; change lanes halfway.
        if (this.t >= this.dropAt) {
          this.dropAt = this.t + 1.0;
          this.drops++;
          sim.dyn.push(placeObstacle('brochure', this.lane, sim.d + this.gap - 1.2));
        }
        if (this.t > 1.6 && this.t - dt <= 1.6) this.lane = otherLane(this.lane, Math.random());
        if (this.t > 3.4) {
          this.go('pitch');
          this.dropAt = 0;
          // He scoops his brochures back up for the pitch, so lining up behind him is safe,
          // and pulls into your lane (once: you can still choose to step away).
          sim.dyn = sim.dyn.filter((o) => o.kind !== 'brochure' || o.z < sim.d - 1);
          this.lane = sim.lane;
        }
        break;
      case 'pitch':
        // Telegraph: pull into your lane and slow down. Jump on the clipboard!
        this.say = 'WAIT! One more offer!';
        this.prompt = { action: null, text: 'Get behind the cart…' };
        this.gap += (14 - this.gap) * Math.min(1, dt * 2);
        if (this.t > 1.0) {
          this.go('slow');
          this.bumped = false;
          this.assist = 0;
        }
        break;
      case 'slow': {
        const inLane = Math.abs(sim.x - this.x) < 1.1;
        // Cue the jump only when it will land; then ease the cart under the jump, so any
        // normal jump from a few metres out comes down on the clipboard.
        this.prompt = this.gap < 7 ? { action: 'jump', text: 'Stomp the clipboard!' } : { action: null, text: 'Get behind the cart…' };
        if (!this.assist && inLane && this.gap < 8 && this.gap > 0.4 && sim.time - sim.lastJumpT < 0.05) {
          this.assist = Math.max(6.5, Math.min(22, (this.gap - 0.2) / 0.38));
        }
        if (this.assist && sim.grounded && sim.time - sim.lastJumpT > 0.2) this.assist = 0;
        this.gap -= (this.assist || 6.5) * dt;
        const rear = sim.d + this.gap;
        const overlap = sim.d + 0.3 > rear - 0.9 && sim.d - 0.3 < rear + SalesmanBoss.cartLen;
        if (inLane && overlap) {
          if (!sim.grounded || sim.y >= 0.4) {
            this.hp--;
            sim.bounce();
            const p = sim.award(200);
            sim.emit({ type: 'stomp', points: p, label: 'CLIPBOARD STOMP' });
            sim.emit({ type: 'bossHit', hp: this.hp });
            if (this.hp <= 0) {
              this.done = this.won = true;
              sim.bossesBeaten++;
              this.say = 'Okay okay, I\'ll take the hint!';
              this.prompt = null;
              sim.award(500);
              sim.word('NO SOLICITING!', 'boss');
              sim.emit({ type: 'bossEnd', won: true });
              this.go('defeated');
              this.lane = sim.lane === 1 ? -1 : 1;
            } else {
              sim.word(this.hp === 2 ? 'NOT INTERESTED!' : 'STILL NO!', 'great');
              this.go('zoom');
            }
            break;
          }
          if (!this.bumped) {
            this.bumped = true;
            sim.hitPlayer('Golf cart');
            this.go('zoom');
          }
        }
        if (this.gap < -4) this.go('zoom');
        break;
      }
      case 'zoom':
        this.prompt = null;
        this.say = 'Think about it!';
        if (this.t < dt * 1.5) this.lane = otherLane(sim.lane, Math.random());
        this.gap += (16 - this.gap) * Math.min(1, dt * 1.6);
        if (this.t > 1.6) this.go('lead');
        break;
      case 'defeated':
        this.spin += dt * 3;
        this.x += Math.sign(this.lane) * dt * 6;
        this.gap -= dt * 6;
        break;
      case 'gone':
        this.prompt = null;
        this.gap += dt * 12;
        break;
    }
  }

  onBoost(): boolean {
    return false;
  }
}

type Pattern = { kind: KindId; lanes: Lane[] }[];

/** The Smart TV: it fires autoplay trailers down the lanes. Arms up to Skip Intro when it offers. */
export class SmartTvBoss implements Boss {
  readonly kind = 'tv' as const;
  readonly name = 'The Smart TV';
  hp = 3;
  readonly maxHp = 3;
  done = false;
  won = false;
  prompt: Prompt | null = null;
  say: string | null = null;
  state: 'intro' | 'fire' | 'cooldown' | 'skip' | 'defeated' | 'gone' = 'intro';
  t = 0;
  /** TV distance ahead, m. */
  gap = 70;
  /** 0..1 glitch flash after a skip. */
  glitch = 0;
  /** What's on the screen. */
  screen = 'ARE YOU STILL WATCHING?';
  private lastBeat = 0;
  private shots = 0;
  private wave = 0;

  constructor(sim: RunnerSim) {
    this.lastBeat = Math.floor(sim.beat);
    sim.word('THE SMART TV', 'boss');
  }

  private go(s: SmartTvBoss['state']) {
    this.state = s;
    this.t = 0;
  }

  private patterns(): Pattern[] {
    const r = () => lanes[(Math.random() * 3) | 0];
    const open = r();
    const blocked = lanes.filter((l) => l !== open);
    return [
      [{ kind: 'trailer', lanes: blocked }],
      [{ kind: 'loadbar', lanes }],
      [{ kind: 'subtitle', lanes }],
      [
        { kind: 'trailer', lanes: [open === 0 ? 1 : 0] },
        { kind: 'loadbar', lanes: lanes.filter((l) => l !== (open === 0 ? 1 : 0)) },
      ],
    ];
  }

  update(sim: RunnerSim, dt: number) {
    this.t += dt;
    this.glitch = Math.max(0, this.glitch - dt * 2);
    if (sim.d > sim.track.length - 40 && !this.done) {
      this.done = true;
      this.prompt = null;
      this.screen = 'NEXT EPISODE IN 5…';
      sim.word('IT AUTOPLAYED', 'bad');
      sim.emit({ type: 'bossEnd', won: false });
      this.go('gone');
    }
    const beat = Math.floor(sim.beat);
    const newBeat = beat !== this.lastBeat;
    this.lastBeat = beat;
    switch (this.state) {
      case 'intro':
        this.say = 'Are you still watching?';
        if (this.t > 2.4) this.go('fire');
        break;
      case 'fire':
        this.say = null;
        this.screen = ['NOW PLAYING: EXPLOSIONS 7', 'TRAILER · TRAILER · TRAILER', 'BASED ON A TRUE AD'][this.wave % 3];
        // A wave every second beat, 4 waves, then a skip window.
        if (newBeat && beat % 2 === 0) {
          const pats = this.patterns();
          const p = pats[this.shots % pats.length];
          for (const part of p) {
            for (const lane of part.lanes) sim.dyn.push(placeObstacle(part.kind, lane, sim.d + 46, { vz: -9 }));
          }
          this.shots++;
          if (this.shots % 4 === 0) {
            this.wave++;
            this.go('cooldown');
          }
        }
        break;
      case 'cooldown':
        // Only offer Skip Intro once the last wave is behind you: never arms up and dodge at once.
        this.screen = 'SKIP INTRO…';
        if (sim.dyn.every((o) => o.z + o.len < sim.d - 0.5) && this.t > 0.4) this.go('skip');
        break;
      case 'skip':
        this.screen = 'SKIP INTRO ▸';
        this.prompt = { action: 'arms', text: 'Skip Intro' };
        if (this.t > 3.0) {
          this.prompt = null;
          sim.word('AUTOPLAYING…', 'bad');
          this.go('fire');
        }
        break;
      case 'defeated':
      case 'gone':
        this.gap += dt * 4;
        break;
    }
  }

  onBoost(sim: RunnerSim): boolean {
    if (this.state !== 'skip') return false;
    this.hp--;
    this.glitch = 1;
    this.prompt = null;
    const p = sim.award(300);
    sim.emit({ type: 'bonus', points: p, label: 'SKIPPED' });
    sim.emit({ type: 'bossHit', hp: this.hp });
    if (this.hp <= 0) {
      this.done = this.won = true;
      sim.bossesBeaten++;
      this.screen = '';
      sim.award(500);
      sim.word('SCREEN OFF!', 'boss');
      sim.emit({ type: 'bossEnd', won: true });
      this.go('defeated');
    } else {
      sim.word('SKIPPED!', 'great');
      this.go('fire');
    }
    return true;
  }
}
