import { placeObstacle, type BossKind, type Lane, type PlacedObstacle, type Pose } from './content';
import type { Gate, RunnerSim } from './sim';

/**
 * Mini bosses. Each runs in the stage's boss arena (a stretch with no placed
 * obstacles), talks to the sim through its public hooks, and never blocks the
 * stage from ending: if you don't beat it, it leaves at the end of the arena.
 */
/** An on-screen cue: what to do, and which move does it (the HUD names the control for the input in use). */
export interface Prompt {
  action: 'jump' | 'arms' | 'crouch' | 'out' | 'shield' | 'punch' | 'sprint' | null;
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
  /** A punch. True = the boss took it. */
  onPunch?(sim: RunnerSim): boolean;
  /** Ground height the boss provides under the runner (cart roof). */
  supportAt?(sim: RunnerSim, prevY: number): number;
}

/** Later waves: tougher bosses. */
function toughen(b: Boss, sim: RunnerSim) {
  const extra = sim.stage.bossExtraHp ?? 0;
  if (!extra) return;
  b.hp += extra;
  (b as { maxHp: number }).maxHp += extra;
}

export function makeBoss(kind: BossKind, sim: RunnerSim): Boss {
  const b =
    kind === 'salesman' ? new SalesmanBoss(sim) : kind === 'tv' ? new TvBoss(sim) : kind === 'jumbotron' ? new JumboBoss(sim) : kind === 'fridge' ? new FridgeBoss(sim) : new BillsBoss(sim);
  toughen(b, sim);
  sim.word(b.name.toUpperCase(), 'boss');
  return b;
}

const LW = 2.1;
const lanes: Lane[] = [-1, 0, 1];
const otherLane = (l: Lane, r: number): Lane => {
  const o = lanes.filter((x) => x !== l);
  return o[Math.floor(r * o.length) % o.length];
};

/**
 * The Salesman's Big Pitch: he tails you in a golf cart and won't take no for an answer.
 * A different move each round: he throws contracts at you (hold the arm shield: every one
 * you block is a "no"), pulls up beside you with a pen (punch it out of his hand), and when
 * he's down to his last offer, gets in front and slows down (stomp the clipboard).
 */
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
  state: 'enter' | 'lead' | 'fliers' | 'pen' | 'pitch' | 'slow' | 'zoom' | 'defeated' | 'gone' = 'enter';
  t = 0;
  /** Cart rear relative to the runner, m. */
  gap = -12;
  lane: Lane;
  x: number;
  /** Cart spin when defeated. */
  spin = 0;
  /** The pen's out (for the renderer), and it got punched away. */
  penOut = 0;
  penLost = false;
  /** He's throwing (arm swing, for the renderer). */
  throwT = 0;
  private dropAt = 0;
  private drops = 0;
  private bumped = false;
  /** Which attack comes next: 0 contracts, 1 pen (the clipboard stomp is always the last hit). */
  private round = 0;
  private volleys = 0;
  private stumblesAtStart = 0;
  private thrown = new Set<PlacedObstacle>();
  static readonly cartLen = 2.6;
  static readonly clipTop = 0.95;

  constructor(sim: RunnerSim) {
    this.lane = otherLane(sim.lane, Math.random());
    this.x = this.lane * LW;
  }

  private go(s: SalesmanBoss['state']) {
    this.state = s;
    this.t = 0;
  }

  private hurt(sim: RunnerSim, label: string, points: number) {
    this.hp--;
    const p = sim.award(points);
    sim.emit({ type: 'bonus', points: p, label });
    sim.emit({ type: 'bossHit', hp: this.hp });
    if (this.hp <= 0) return this.win(sim);
    sim.word(label, 'great');
    this.round++;
    this.go('zoom');
  }

  private win(sim: RunnerSim) {
    this.done = this.won = true;
    sim.bossesBeaten++;
    this.say = "Okay okay, I'll take the hint!";
    this.prompt = null;
    sim.award(500);
    sim.word('NO SOLICITING!', 'boss');
    sim.emit({ type: 'bossEnd', won: true });
    this.go('defeated');
    this.lane = sim.lane === 1 ? -1 : 1;
  }

  /** The next attack: contracts or the pen, then (on his last hit point) the clipboard. */
  private nextAttack(sim: RunnerSim) {
    this.stumblesAtStart = sim.stumbles;
    if (this.hp <= 1) {
      this.go('pitch');
      sim.dyn = sim.dyn.filter((o) => o.kind !== 'brochure' || o.z < sim.d - 1);
      this.lane = sim.lane;
      return;
    }
    if (this.round % 2 === 0) {
      this.volleys = 0;
      this.thrown.clear();
      this.lane = 0;
      this.go('fliers');
    } else {
      // Beside you: the lane next to yours.
      this.lane = sim.lane === 0 ? (Math.random() < 0.5 ? -1 : 1) : 0;
      this.penOut = 0;
      this.penLost = false;
      this.go('pen');
    }
  }

  update(sim: RunnerSim, dt: number) {
    this.t += dt;
    this.throwT = Math.max(0, this.throwT - dt);
    const nearEnd = sim.d > sim.track.bossEnd - 45;
    if (nearEnd && !this.done) {
      this.done = true;
      this.prompt = null;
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
        this.prompt = null;
        this.say = this.drops % 2 ? 'Gutters! Solar! Knives!' : 'Brochures for everyone!';
        this.gap += (16 - this.gap) * Math.min(1, dt * 2);
        // Drop a brochure stack every second; change lanes halfway.
        if (this.t >= this.dropAt) {
          this.dropAt = this.t + 1.0;
          this.drops++;
          sim.dyn.push(placeObstacle('brochure', this.lane, sim.d + this.gap - 1.2));
        }
        if (this.t > 1.6 && this.t - dt <= 1.6) this.lane = otherLane(this.lane, Math.random());
        if (this.t > 3.2) {
          this.dropAt = 0;
          this.nextAttack(sim);
        }
        break;
      case 'fliers': {
        // Turned round in his seat, throwing contracts down all three lanes. Shield!
        this.say = ['Sign HERE!', 'And HERE!', 'Initial HERE!'][this.volleys % 3];
        this.gap += (20 - this.gap) * Math.min(1, dt * 2);
        this.prompt = { action: 'shield', text: 'Block the contracts!' };
        if (this.volleys < 3 && this.t > 0.9 + this.volleys * 1.15) {
          this.volleys++;
          this.throwT = 0.35;
          for (const l of lanes) {
            const o = placeObstacle('contract', l, sim.d + this.gap - 0.5, { vz: -9 });
            o.meet = o.z;
            sim.dyn.push(o);
            this.thrown.add(o);
          }
        }
        // All thrown and gone past you?
        const flying = [...this.thrown].some((o) => !o.smashed && !o.hit && o.z + o.len > sim.d - 0.5);
        if (this.volleys >= 3 && !flying) {
          if (sim.stumbles === this.stumblesAtStart) this.hurt(sim, 'REFUSED!', 300);
          else {
            sim.word('THAT ONE STUCK', 'bad');
            this.go('zoom');
          }
        }
        break;
      }
      case 'pen': {
        // Drops back beside you with a giant pen out. Punch it away.
        this.gap += (-0.6 - this.gap) * Math.min(1, dt * 2.2);
        const beside = Math.abs(this.gap + 0.6) < 1.6;
        this.penOut = Math.min(1, this.penOut + (beside ? dt * 3 : 0));
        this.say = beside ? 'Just a quick signature!' : 'Wait up!';
        this.prompt = beside ? { action: 'punch', text: 'Punch the pen away!' } : { action: null, text: 'He’s pulling up beside you…' };
        // Step into his lane and you run into the cart.
        if (beside && sim.lane === this.lane && !this.bumped) {
          this.bumped = true;
          sim.hitPlayer('Golf cart');
        }
        if (this.t > 5.5) {
          sim.word('YOU SIGNED UP FOR GUTTERS', 'bad');
          this.go('zoom');
        }
        break;
      }
      case 'pitch':
        // Last offer: pull into your lane and slow down. Jump on the clipboard!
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
            sim.bounce();
            const p = sim.award(200);
            sim.emit({ type: 'stomp', points: p, label: 'CLIPBOARD STOMP' });
            this.hurt(sim, 'NOT INTERESTED!', 0);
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
        this.penOut = Math.max(0, this.penOut - dt * 3);
        this.say = this.penLost ? 'My lucky pen!' : 'Think about it!';
        if (this.t < dt * 1.5) this.lane = otherLane(sim.lane, Math.random());
        this.gap += (16 - this.gap) * Math.min(1, dt * 1.6);
        if (this.t > 1.6) {
          this.bumped = false;
          this.go('lead');
        }
        break;
      case 'defeated':
        // Pull over ahead of you, half off the road, so you see who he really was; then spin out.
        this.gap += (11 - this.gap) * Math.min(1, dt * 2.5);
        this.x += (Math.sign(this.lane || 1) * 3.6 - this.x) * Math.min(1, dt * 2);
        if (this.t > 3.5) {
          this.spin += dt * 3;
          this.gap -= dt * 8;
        }
        break;
      case 'gone':
        this.prompt = null;
        this.gap += dt * 12;
        break;
    }
  }

  onPunch(sim: RunnerSim): boolean {
    if (this.state !== 'pen' || this.penOut < 0.5 || this.penLost) return false;
    // Beside you, one lane over: the punch connects.
    if (Math.abs(this.lane - sim.lane) !== 1) return false;
    this.penLost = true;
    this.hurt(sim, 'NOT SIGNING!', 300);
    return true;
  }

  onBoost(): boolean {
    return false;
  }
}

// ---------------------------------------------------------------- the Smart TV

/**
 * The Smart TV backs away down the rug on its wheeled stand, whipping cables across
 * the lanes, and attacks a different way each round:
 * - COPY ME: it flashes three poses, then beams the same three shapes at you as walls.
 *   Strike each one to get through; all three and it glitches.
 * - AUTOPLAY: it charges a beam down your lane. Hold the arm shield and it bounces back.
 * - Down to its last bar: it parks behind a stair of books. Climb them, leap off the
 *   footstool and land on its power button.
 */
export class TvBoss implements Boss {
  readonly kind = 'tv' as const;
  readonly name = 'The Smart TV';
  hp = 3;
  readonly maxHp = 3;
  done = false;
  won = false;
  prompt: Prompt | null = null;
  say: string | null = null;
  state: 'retreat' | 'simon' | 'beam' | 'steps' | 'hit' | 'defeated' | 'gone' = 'retreat';
  t = 0;
  lane: Lane = 0;
  x = 0;
  /** TV rear relative to the runner, m. */
  gap = 30;
  glitch = 0;
  screen = 'ARE YOU STILL WATCHING?';
  /** Autoplay beam: 0 off, charging (0..1), and firing. */
  charge = 0;
  firing = false;
  /** How long the beam has been bounced back by your shield. */
  reflected = 0;
  /** Where it parks (track z of its rear) during 'steps'. */
  private parkZ = 0;
  private whipAt = 0;
  private whips = 0;
  private round = 0;
  private seq: Pose[] = [];
  private gates: Gate[] = [];
  static readonly top = 3.6;
  static readonly len = 2;

  constructor(sim: RunnerSim) {
    this.lane = otherLane(sim.lane, 0.5);
    this.x = this.lane * LW;
  }

  private go(s: TvBoss['state']) {
    this.state = s;
    this.t = 0;
  }

  private hurt(sim: RunnerSim, label: string) {
    this.hp--;
    this.glitch = 1;
    const p = sim.award(300);
    sim.emit({ type: 'bonus', points: p, label });
    sim.emit({ type: 'bossHit', hp: this.hp });
    if (this.hp <= 0) return this.win(sim);
    sim.word(label, 'great');
    this.round++;
    this.go('hit');
  }

  private nextAttack(sim: RunnerSim) {
    if (this.hp <= 1) {
      // Park behind a stair of books in its lane: book, stack, footstool, (gap), TV.
      const z0 = sim.d + 26;
      sim.dyn.push(placeObstacle('book', this.lane, z0));
      sim.dyn.push(placeObstacle('bookstack', this.lane, z0 + 1.6 + 2.2));
      sim.dyn.push(placeObstacle('footstool', this.lane, z0 + 1.6 + 2.2 + 1.8 + 2.4));
      this.parkZ = z0 + 1.6 + 2.2 + 1.8 + 2.4 + 6 + 3.2;
      this.go('steps');
      return;
    }
    if (this.round % 2 === 0) {
      const all: Pose[] = ['up', 'out', 'shield', 'crouch'];
      this.seq = [];
      for (let i = 0; i < 3; i++) {
        const opts = all.filter((p) => p !== this.seq[i - 1]);
        this.seq.push(opts[Math.floor(Math.random() * opts.length)]);
      }
      this.gates = [];
      this.go('simon');
    } else {
      this.charge = 0;
      this.firing = false;
      this.reflected = 0;
      this.go('beam');
    }
  }

  update(sim: RunnerSim, dt: number) {
    this.t += dt;
    this.glitch = Math.max(0, this.glitch - dt * 2);
    this.x += (this.lane * LW - this.x) * Math.min(1, dt * 3);
    if (sim.d > sim.track.bossEnd - 50 && !this.done) {
      this.done = true;
      this.prompt = null;
      this.firing = false;
      this.screen = 'NEXT EPISODE IN 5…';
      sim.word('IT AUTOPLAYED', 'bad');
      sim.emit({ type: 'bossEnd', won: false });
      this.go('gone');
    }
    switch (this.state) {
      case 'retreat':
        this.prompt = null;
        this.say = this.whips % 2 ? 'Autoplay in 3…' : 'Are you still watching?';
        this.screen = ['NOW PLAYING: EXPLOSIONS 7', 'TRAILER · TRAILER', 'BASED ON A TRUE AD'][this.whips % 3];
        this.gap += (20 - this.gap) * Math.min(1, dt * 1.5);
        // Whip a cable across two lanes behind it every ~1.2 s (jump it).
        if (this.t >= this.whipAt) {
          this.whipAt = this.t + 1.25;
          this.whips++;
          const free = lanes[(Math.random() * 3) | 0];
          for (const l of lanes) if (l !== free) sim.dyn.push(placeObstacle('cable', l, sim.d + this.gap - 1));
          if (this.whips % 4 === 0) this.lane = otherLane(this.lane, Math.random());
        }
        if (this.t > 3.2) this.nextAttack(sim);
        break;
      case 'simon': {
        // Show the three poses, one at a time, then send them down the rug as walls.
        this.gap += (24 - this.gap) * Math.min(1, dt * 1.5);
        const show = 0.9;
        const i = Math.floor(this.t / show);
        if (i < 3) {
          this.say = i === 0 ? 'COPY ME!' : null;
          this.screen = `COPY ME · ${i + 1}/3 · ${POSE_WORD[this.seq[i]]}`;
          this.prompt = { action: null, text: `Remember: ${this.seq.map((p) => POSE_WORD[p]).join(' · ')}` };
        } else if (!this.gates.length) {
          this.screen = 'NOW YOU';
          for (let k = 0; k < 3; k++) {
            const g: Gate = { id: 900000 + Math.floor(Math.random() * 99999), z: sim.d + 28 + k * 11, pose: this.seq[k], who: 'tv', label: 'COPIED!', done: false, ok: false };
            this.gates.push(g);
            sim.gates.push(g);
          }
        } else {
          const next = this.gates.find((g) => !g.done);
          this.prompt = next ? { action: POSE_ACTION[next.pose], text: `Copy it: ${POSE_WORD[next.pose].toLowerCase()}` } : null;
          if (!next) {
            if (this.gates.every((g) => g.ok)) this.hurt(sim, 'PERFECT COPY!');
            else {
              sim.word('BAD COPY', 'bad');
              this.round++;
              this.go('hit');
            }
          }
        }
        break;
      }
      case 'beam': {
        // Lines up on your lane, charges, fires down it. Shield bounces it back.
        this.gap += (16 - this.gap) * Math.min(1, dt * 2);
        if (this.t < 1.4) {
          this.lane = sim.lane;
          this.charge = this.t / 1.4;
          this.screen = `AUTOPLAY IN ${Math.max(1, Math.ceil((1.4 - this.t) * 2))}…`;
          this.say = 'Autoplay in 3…';
          this.prompt = { action: 'shield', text: 'Shield up!' };
          break;
        }
        this.firing = this.t < 3.6;
        this.screen = 'AUTOPLAY ▶▶▶';
        if (this.firing && sim.lane === this.lane) {
          if (sim.posed('shield', 0.1)) {
            this.reflected += dt;
            this.glitch = Math.max(this.glitch, 0.5);
            this.prompt = { action: 'shield', text: 'Hold it… bounce it back!' };
            if (this.reflected >= 1.0) {
              this.firing = false;
              this.hurt(sim, 'BOUNCED BACK!');
            }
          } else {
            this.prompt = { action: 'shield', text: 'Shield up!' };
            sim.hitPlayer('Autoplay beam');
          }
        } else this.prompt = this.firing ? { action: 'shield', text: 'Get in front of it and shield!' } : null;
        if (!this.firing && this.state === 'beam') {
          sim.word('IT KEEPS PLAYING', 'bad');
          this.round++;
          this.go('hit');
        }
        break;
      }
      case 'steps': {
        this.gap = this.parkZ - sim.d;
        this.screen = 'POWER ▼';
        const onTop = sim.support?.kind === 'footstool' && sim.support.lane === this.lane;
        const inLane = Math.abs(sim.x - this.x) < 1.1;
        this.prompt = onTop ? { action: 'jump', text: 'Leap onto the TV' } : inLane ? { action: null, text: 'Climb the books!' } : { action: null, text: 'Get in its lane: climb the books!' };
        const overlap = sim.d + 0.3 > this.parkZ && sim.d - 0.3 < this.parkZ + TvBoss.len;
        if (overlap && inLane) {
          if (sim.y >= TvBoss.top - 0.6) {
            sim.bounce();
            sim.emit({ type: 'stomp', points: sim.award(100), label: 'POWER BUTTON' });
            this.hurt(sim, 'STANDBY!');
          } else {
            sim.hitPlayer('The Smart TV');
            this.go('hit');
          }
          break;
        }
        if (sim.d > this.parkZ + TvBoss.len + 1) {
          sim.word('MISSED IT', 'bad');
          this.go('hit');
        }
        break;
      }
      case 'hit':
        this.prompt = null;
        this.firing = false;
        this.charge = 0;
        this.gap += 14 * dt;
        if (this.t > 1.2) {
          this.whipAt = 0;
          this.go('retreat');
        }
        break;
      case 'defeated':
        // Hold in view while the mask comes off.
        this.prompt = null;
        this.gap += (13 - this.gap) * Math.min(1, dt * 2);
        break;
      case 'gone':
        this.prompt = null;
        this.gap += dt * 6;
        break;
    }
  }

  private win(sim: RunnerSim) {
    this.done = this.won = true;
    this.prompt = null;
    this.firing = false;
    this.screen = '@alien';
    this.say = 'Are you still… oh. Hi.';
    sim.bossesBeaten++;
    sim.award(1200);
    sim.word('SCREEN OFF!', 'boss');
    sim.emit({ type: 'bossEnd', won: true });
    this.go('defeated');
  }

  onBoost(): boolean {
    return false;
  }
}

const POSE_WORD: Record<Pose, string> = { up: 'ARMS UP', out: 'ARMS OUT', shield: 'SHIELD', crouch: 'CROUCH' };
const POSE_ACTION: Record<Pose, Prompt['action']> = { up: 'arms', out: 'out', shield: 'shield', crouch: 'crouch' };

// ---------------------------------------------------------------- the Jumbotron

/**
 * The Jumbotron rides on a flatbed truck. It charges straight down a lane at
 * you three times (dodge: headlights, horn, chevrons), then parks with its
 * loading ramp down: run up the ramp onto the bed and, up there, raise your
 * arms to pull its plug.
 */
export class JumboBoss implements Boss {
  readonly kind = 'jumbotron' as const;
  readonly name = 'The Jumbotron';
  hp = 3;
  readonly maxHp = 3;
  done = false;
  won = false;
  prompt: Prompt | null = null;
  say: string | null = null;
  state: 'charge' | 'park' | 'hit' | 'defeated' | 'gone' = 'charge';
  t = 0;
  glitch = 0;
  screen = 'THIS AD CANNOT BE SKIPPED';
  /** The truck currently on the road (charging or parked). */
  truck: PlacedObstacle | null = null;
  private charges = 0;
  private nextAt = 0.8;
  private lastLane: Lane = 0;

  constructor(_sim: RunnerSim) {}

  get x() {
    return this.truck ? this.truck.x : 0;
  }

  get gap() {
    return this.truck ? this.truck.z : 0;
  }

  private go(s: JumboBoss['state']) {
    this.state = s;
    this.t = 0;
  }

  update(sim: RunnerSim, dt: number) {
    this.t += dt;
    this.glitch = Math.max(0, this.glitch - dt * 2);
    if (sim.d > sim.track.bossEnd - 50 && !this.done) {
      this.done = true;
      this.prompt = null;
      sim.word('IT KEPT PLAYING', 'bad');
      sim.emit({ type: 'bossEnd', won: false });
      this.go('gone');
    }
    switch (this.state) {
      case 'charge':
        this.prompt = null;
        this.screen = ['50% OFF* *OF NOTHING', 'BUY NOW · THINK LATER', 'YOU NEED THIS'][this.charges % 3];
        this.say = this.charges ? null : 'THIS AD CANNOT BE SKIPPED';
        if (this.t >= this.nextAt) {
          const lane = otherLane(this.lastLane, Math.random());
          this.lastLane = lane;
          const o = placeObstacle('jumbotruck', lane, sim.d + 80, { vz: -11 });
          o.meet = o.z;
          sim.dyn.push(o);
          this.truck = o;
          this.charges++;
          this.nextAt = this.t + 2.4;
          if (this.charges % 2 === 0) this.nextAt = this.t + 3.4;
        }
        if (this.charges > 0 && this.charges % 2 === 0 && this.t >= this.nextAt - 0.01) {
          // Park ahead, ramp down, in a lane next to you.
          const lane = sim.lane;
          const z = sim.d + 34;
          sim.dyn.push(placeObstacle('rampHi', lane, z));
          const t = placeObstacle('jumbotruck', lane, z + 10);
          sim.dyn.push(t);
          this.truck = t;
          this.go('park');
        }
        break;
      case 'park': {
        const on = sim.support === this.truck;
        this.screen = on ? 'UNPLUG ME ▼' : 'BUY NOW';
        this.prompt = on ? { action: 'arms', text: 'Pull the plug' } : { action: null, text: 'Up the ramp onto the truck!' };
        if (this.truck && sim.d > this.truck.z + this.truck.len + 1) {
          sim.word('IT DROVE OFF', 'bad');
          this.go('hit');
        }
        break;
      }
      case 'hit':
        this.prompt = null;
        if (this.t > 1.2) {
          this.nextAt = 0.6;
          this.go('charge');
        }
        break;
      case 'defeated':
      case 'gone':
        this.prompt = null;
        break;
    }
  }

  onBoost(sim: RunnerSim): boolean {
    if (this.state !== 'park' || sim.support !== this.truck) return false;
    this.hp--;
    this.glitch = 1;
    const p = sim.award(300);
    sim.emit({ type: 'bonus', points: p, label: 'UNPLUGGED' });
    sim.emit({ type: 'bossHit', hp: this.hp });
    if (this.hp <= 0) {
      this.done = this.won = true;
      this.prompt = null;
      this.screen = '@alien';
      this.say = 'Blast. The driver was me.';
      // It pulls away ahead with you on board, then you hop down.
      if (this.truck) this.truck.vz = sim.speed * 0.92;
      sim.bossesBeaten++;
      sim.award(1200);
      sim.word('BLACKOUT!', 'boss');
      sim.emit({ type: 'bossEnd', won: true });
      this.go('defeated');
    } else {
      sim.word('UNPLUGGED!', 'great');
      this.go('hit');
    }
    return true;
  }
}

// ---------------------------------------------------------------- the Fridge

/**
 * The Firmware-Updating Fridge rolls along ahead of you in one lane. It ices a
 * lane (a lane change from there slides you two lanes) and rolls ice cubes at
 * you; then its door swings open into the lane beside it: be in that lane and
 * raise your arms to slam it. Don't stand there doing nothing.
 */
export class FridgeBoss implements Boss {
  readonly kind = 'fridge' as const;
  readonly name = 'The Firmware-Updating Fridge';
  hp = 3;
  readonly maxHp = 3;
  done = false;
  won = false;
  prompt: Prompt | null = null;
  say: string | null = null;
  state: 'roll' | 'warn' | 'open' | 'hit' | 'defeated' | 'gone' = 'roll';
  t = 0;
  lane: Lane = 0;
  x = 0;
  gap = 16;
  glitch = 0;
  screen = 'UPDATE 3 OF 47';
  /** Door angle 0..1, and which side it opens to (−1 left, +1 right). */
  door = 0;
  doorSide: -1 | 1 = 1;
  private rollAt = 0;

  constructor(sim: RunnerSim) {
    this.lane = 0;
    this.x = 0;
    sim.icedLane = null;
  }

  private go(s: FridgeBoss['state']) {
    this.state = s;
    this.t = 0;
  }

  get doorLane(): Lane {
    return (this.lane + this.doorSide) as Lane;
  }

  update(sim: RunnerSim, dt: number) {
    this.t += dt;
    this.glitch = Math.max(0, this.glitch - dt * 2);
    this.x += (this.lane * LW - this.x) * Math.min(1, dt * 3);
    this.gap += (16 - this.gap) * Math.min(1, dt * 2);
    if (sim.d > sim.track.bossEnd - 50 && !this.done) {
      this.done = true;
      this.prompt = null;
      sim.icedLane = null;
      sim.word('IT KEPT UPDATING', 'bad');
      sim.emit({ type: 'bossEnd', won: false });
      this.go('gone');
    }
    this.door += ((this.state === 'open' || this.state === 'defeated' ? 1 : this.state === 'warn' ? 0.15 : 0) - this.door) * Math.min(1, dt * 6);
    switch (this.state) {
      case 'roll':
        this.prompt = null;
        this.say = this.t < 1 ? 'Update 3 of 47. Please wait.' : null;
        this.screen = ['INSTALLING ICE 2.0', 'RECALIBRATING CHEESE', 'UPDATE 4 OF 47'][this.hp % 3];
        if (this.t < dt * 1.5) sim.icedLane = otherLane(this.lane, Math.random());
        if (this.t >= this.rollAt) {
          this.rollAt = this.t + 1.1;
          const l = otherLane(this.lane, Math.random());
          const o = placeObstacle('icecube', l, sim.d + 45, { vz: -8 });
          o.meet = o.z;
          sim.dyn.push(o);
        }
        if (this.t > 3.8) {
          this.lane = ([-1, 0, 1] as Lane[])[(Math.random() * 3) | 0];
          this.doorSide = this.lane === -1 ? 1 : this.lane === 1 ? -1 : Math.random() < 0.5 ? -1 : 1;
          sim.icedLane = null;
          this.go('warn');
        }
        break;
      case 'warn':
        this.screen = 'DOOR AJAR';
        this.prompt = { action: null, text: 'Its door is opening: get beside it!' };
        if (this.t > 1.5) this.go('open');
        break;
      case 'open': {
        const there = sim.lane === this.doorLane;
        this.prompt = there ? { action: 'arms', text: 'Slam the door' } : { action: null, text: 'Get in the door lane!' };
        if (this.t > 2.2) {
          // Nobody slammed it: it swings into its lane.
          if (there) sim.hitPlayer('Fridge door');
          sim.word('STILL UPDATING…', 'bad');
          this.go('hit');
        }
        break;
      }
      case 'hit':
        this.prompt = null;
        if (this.t > 1) {
          this.rollAt = 0.5;
          this.go('roll');
        }
        break;
      case 'defeated':
        this.prompt = null;
        break;
      case 'gone':
        this.prompt = null;
        this.gap += dt * 6;
        break;
    }
  }

  onBoost(sim: RunnerSim): boolean {
    if (this.state !== 'open' || sim.lane !== this.doorLane) return false;
    this.hp--;
    this.glitch = 1;
    const p = sim.award(300);
    sim.emit({ type: 'bonus', points: p, label: 'SLAM!' });
    sim.emit({ type: 'bossHit', hp: this.hp });
    if (this.hp <= 0) {
      this.done = this.won = true;
      this.prompt = null;
      this.screen = '@alien';
      this.say = 'Close the door, you\'re letting the cold out!';
      sim.icedLane = null;
      sim.bossesBeaten++;
      sim.award(1200);
      sim.word('FACTORY RESET!', 'boss');
      sim.emit({ type: 'bossEnd', won: true });
      this.go('defeated');
    } else {
      sim.word('SLAMMED!', 'great');
      this.go('hit');
    }
    return true;
  }
}

// ---------------------------------------------------------------- the Bills

/**
 * The Bills chase you down your own street: a reverse chase. They creep up
 * from behind; running hard pushes them back; envelope piles drop ahead of
 * you: crouch-slide through one to smash a Late Fee (and knock the Bills
 * back), or jump it and keep your distance. Four smashes and they're paid.
 */
export class BillsBoss implements Boss {
  readonly kind = 'bills' as const;
  readonly name = 'The Bills';
  hp = 4;
  readonly maxHp = 4;
  done = false;
  won = false;
  prompt: Prompt | null = null;
  say: string | null = null;
  state: 'chase' | 'defeated' | 'gone' = 'chase';
  t = 0;
  x = 0;
  /** How far behind you they are, m. */
  behind = 26;
  glitch = 0;
  screen = 'YOU HAVE 4 UNPAID ITEMS';
  private dropAt = 1.5;
  private piles = new Set<PlacedObstacle>();

  constructor(sim: RunnerSim) {
    this.x = sim.x;
  }

  get gap() {
    return -this.behind;
  }

  update(sim: RunnerSim, dt: number) {
    this.t += dt;
    this.glitch = Math.max(0, this.glitch - dt * 2);
    this.x += (sim.x - this.x) * Math.min(1, dt * 2);
    if (this.state === 'defeated') {
      // They stumble past you and stop ahead, so you see what they really are.
      this.behind += (-12 - this.behind) * Math.min(1, dt * 2.5);
      return;
    }
    if (this.state !== 'chase') {
      this.behind += dt * 10;
      return;
    }
    if (sim.d > sim.track.bossEnd - 50) {
      this.done = true;
      this.prompt = null;
      sim.word('SEE YOU NEXT MONTH', 'bad');
      sim.emit({ type: 'bossEnd', won: false });
      this.state = 'gone';
      return;
    }
    // They creep up; running hard in place pushes them back; stumbles let them close in.
    this.behind += (sim.effort * 1.6 - 1.4) * dt;
    if (sim.stumbleT > 0) this.behind -= 5 * dt;
    this.screen = ['UTILITIES · DUE TODAY', 'SUBSCRIPTION RENEWED', 'THE LATE FEE', 'FINAL NOTICE'][4 - this.hp] ?? '';
    this.say = this.t < 2 ? 'You have 4 unpaid items.' : null;
    // Drop envelope piles in your lane.
    if (this.t >= this.dropAt) {
      this.dropAt = this.t + 2.6;
      const o = placeObstacle('envpile', sim.lane, sim.d + 34);
      sim.dyn.push(o);
      this.piles.add(o);
    }
    for (const o of this.piles) {
      if (o.smashed) {
        this.piles.delete(o);
        this.hp--;
        this.behind += 6;
        this.glitch = 1;
        sim.emit({ type: 'bossHit', hp: this.hp });
        if (this.hp <= 0) {
          this.done = this.won = true;
          this.prompt = null;
          this.state = 'defeated';
          this.screen = '@alien';
          this.say = 'You… you paid us? Nobody pays us.';
          sim.bossesBeaten++;
          sim.award(1500);
          sim.word('ALL PAID UP!', 'boss');
          sim.emit({ type: 'bossEnd', won: true });
          return;
        }
        sim.word(['', 'PAID!', 'PAID!', 'LATE FEE SMASHED!'][this.hp] || 'PAID!', 'great');
      } else if (o.z + o.len < sim.d - 2) this.piles.delete(o);
    }
    const next = [...this.piles].find((o) => o.z > sim.d && o.z - sim.d < 16 && o.lane === sim.lane);
    this.prompt = next ? { action: 'crouch', text: 'Slide through the envelopes' } : this.behind < 8 ? { action: null, text: 'They’re right behind you: run!' } : null;
    if (this.behind <= 0.8) {
      sim.catchPlayer();
      this.behind = 18;
    }
  }

  onBoost(): boolean {
    return false;
  }
}
