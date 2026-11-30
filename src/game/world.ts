import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { makeCap, makeCoin, makeRunner, tex, type Runner, type RunnerLook } from './art';
import { SalesmanBoss, SmartTvBoss } from './boss';
import type { PlacedCoin, PlacedObstacle, Track } from './content';
import { box, makeBossTv, makeGolfCart, makeLateFee, makeObstacle, makeRoboVac, makeSpecial, std, TvScreen } from './props';
import { TUNE, type RunnerSim } from './sim';

const LW = TUNE.laneW;
const VIEW_AHEAD = 140;
const VIEW_BEHIND = 12;

// ---------- environments ----------

interface Env {
  group: THREE.Group;
  background: THREE.Texture;
  fog: THREE.Fog;
  update?(d: number, t: number): void;
}

const HOUSE_COLORS = ['#c9d6df', '#e8d8b8', '#b9cfb0', '#e6c3b3', '#d8d0e6', '#f0e6c8'];

function residentialEnv(track: Track): Env {
  const g = new THREE.Group();
  const L = track.length + 260;
  const road = new THREE.Mesh(new THREE.PlaneGeometry(8.2, L), std('#fff', 0.92, { map: tex.asphalt() }));
  road.rotation.x = -Math.PI / 2;
  road.position.z = -L / 2 + 60;
  road.receiveShadow = true;
  g.add(road);
  for (const side of [-1, 1]) {
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(3, L), std('#fff', 0.95, { map: tex.sidewalk() }));
    walk.rotation.x = -Math.PI / 2;
    walk.position.set(side * 5.6, 0.12, -L / 2 + 60);
    walk.receiveShadow = true;
    g.add(walk);
    const curb = box(0.25, 0.14, L, std('#b6b1a6'), side * 4.15, 0.07, -L / 2 + 60, false);
    g.add(curb);
  }
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(260, L), std('#fff', 1, { map: tex.grass() }));
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(0, -0.02, -L / 2 + 60);
  grass.receiveShadow = true;
  g.add(grass);

  // Lane dashes.
  const dashMat = std('#f3efe2', 0.6);
  const dashGeo = new THREE.PlaneGeometry(0.12, 2.6);
  for (let z = -40; z < L - 60; z += 7) {
    for (const x of [-LW / 2, LW / 2]) {
      const d = new THREE.Mesh(dashGeo, dashMat);
      d.rotation.x = -Math.PI / 2;
      d.position.set(x, 0.01, -z);
      d.receiveShadow = true;
      g.add(d);
    }
  }

  // Houses, hedges, trees, lamps.
  const roofMat = [std('#6d4c41', 0.8), std('#4e5560', 0.8), std('#8d3f2f', 0.8)];
  const doorMat = std('#7a3b2a', 0.6);
  const winMat = std('#a9c6d9', 0.15, { metalness: 0.3, emissive: '#ffd89a', emissiveIntensity: 0.18 });
  const trimMat = std('#fafafa', 0.6);
  const hedgeMat = std('#3f6e2c', 0.95);
  const trunkMat = std('#6b4a32', 0.9);
  const leafMat = [std('#4f8a3a', 0.9), std('#6b9a3e', 0.9), std('#3d7a3a', 0.9)];
  const lampMat = std('#2b2f33', 0.5, { metalness: 0.6 });
  const fenceMat = std('#f5f5f0', 0.7);
  const sidingCache = HOUSE_COLORS.map((c) => std('#fff', 0.85, { map: tex.siding(c) }));
  const roofGeo = new THREE.CylinderGeometry(0.01, 1, 1, 4, 1);
  roofGeo.rotateY(Math.PI / 4);
  let k = 0;
  for (let z = -30; z < L - 80; z += 17) {
    for (const side of [-1, 1]) {
      k++;
      const x = side * (17 + ((k * 7) % 4));
      const h = 4.5 + ((k * 13) % 3) * 0.8;
      const w = 10 + ((k * 5) % 3);
      const house = new THREE.Group();
      house.position.set(x, 0, -z);
      house.add(box(w, h, 9, sidingCache[k % sidingCache.length], 0, h / 2, 0));
      const roof = new THREE.Mesh(roofGeo, roofMat[k % 3]);
      roof.scale.set(w * 0.78, 3.2, 7);
      roof.position.y = h + 1.6;
      roof.castShadow = true;
      house.add(roof);
      const fx = -side * 4.52;
      house.add(box(0.1, 2.3, 1.2, doorMat, fx, 1.15, 0, false));
      for (const wz of [-2.8, 2.8]) {
        house.add(box(0.1, 1.3, 1.6, winMat, fx, 2.4, wz, false));
        house.add(box(0.14, 0.12, 1.8, trimMat, fx, 1.7, wz, false));
      }
      g.add(house);
      // Hedge or fence along the sidewalk.
      if (k % 3) g.add(box(1.1, 1.1, 12, hedgeMat, side * 7.8, 0.55, -z));
      else for (let p = -5; p <= 5; p += 0.6) g.add(box(0.1, 0.9, 0.1, fenceMat, side * 7.6, 0.45, -z + p, false));
      // Tree.
      if (k % 2) {
        const tz = -z - 8;
        g.add(box(0.35, 2.6, 0.35, trunkMat, side * 9.5, 1.3, tz));
        const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(2.1, 1), leafMat[k % 3]);
        crown.position.set(side * 9.5, 3.9, tz);
        crown.castShadow = true;
        g.add(crown);
      }
      // Street lamp.
      if (k % 4 === 0) {
        g.add(box(0.14, 5, 0.14, lampMat, side * 4.6, 2.5, -z + 4));
        g.add(box(1.0, 0.12, 0.25, lampMat, side * 4.15, 5, -z + 4));
      }
      // Mailbox.
      if (k % 3 === 1) {
        g.add(box(0.1, 1.0, 0.1, trunkMat, side * 7.0, 0.5, -z + 3, false));
        g.add(box(0.35, 0.3, 0.55, std('#2b3a55', 0.4, { metalness: 0.5 }), side * 7.0, 1.1, -z + 3));
      }
    }
  }
  return {
    group: g,
    background: tex.sky('#7fb6e6', '#f3d9b0'),
    fog: new THREE.Fog('#efd7b4', 60, 170),
  };
}

function livingEnv(track: Track): Env {
  const g = new THREE.Group();
  const L = track.length + 200;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, L), new THREE.MeshPhysicalMaterial({ map: tex.floorboards(), roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.25 }));
  floor.material.map!.repeat.set(8, L / 14);
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -L / 2 + 40;
  floor.receiveShadow = true;
  g.add(floor);
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(LW * 3 + 1.0, L), std('#fff', 1, { map: tex.rug() }));
  rug.material.map!.repeat.set(1, L / 10);
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.02, -L / 2 + 40);
  rug.receiveShadow = true;
  g.add(rug);

  const wallMat = std('#fff', 0.95, { map: tex.wallpaper() });
  (wallMat.map as THREE.Texture).repeat.set(L / 20, 3);
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(L, 75), wallMat);
    wall.rotation.y = -side * Math.PI / 2;
    wall.position.set(side * 48, 37.5, -L / 2 + 40);
    wall.receiveShadow = true;
    g.add(wall);
    g.add(box(0.8, 3.6, L, std('#f4efe6', 0.6), side * 47.6, 1.8, -L / 2 + 40, false));
  }

  // Giant furniture (normal furniture ×30), alternating sides.
  const velvet = std('#2f6b6b', 1);
  const velvetDark = std('#245757', 1);
  const wood = std('#6b4428', 0.5);
  const shade = std('#f6e3b4', 0.9, { emissive: '#ffcf7a', emissiveIntensity: 0.6, side: THREE.DoubleSide });
  const pot = std('#b4573a', 0.7);
  const leaf = std('#3f7f3a', 0.8);
  const books = [std('#8f2f2f'), std('#2f4f8f'), std('#d9a441'), std('#2f7f5f'), std('#5f3f7f')];
  for (let z = 20, i = 0; z < L - 60; z += 70, i++) {
    const side = i % 2 ? 1 : -1;
    const kind = i % 4;
    const grp = new THREE.Group();
    grp.position.set(side * 30, 0, -z);
    if (kind === 0) {
      // Sofa: 2.1 m long, 0.9 m tall at ×30 → we show a section.
      grp.add(box(22, 12, 60, velvet, 0, 6, 0));
      grp.add(box(7, 26, 60, velvetDark, side * 9, 13, 0));
      for (const cz of [-15, 15]) grp.add(box(16, 4, 28, velvet, -side * 2, 14, cz));
      grp.add(box(22, 18, 7, velvetDark, 0, 9, 33));
    } else if (kind === 1) {
      // Floor lamp.
      grp.add(box(8, 1.5, 8, wood, 0, 0.75, 0));
      grp.add(box(1.2, 44, 1.2, std('#c9a24a', 0.3, { metalness: 0.8 }), 0, 22, 0));
      const s = new THREE.Mesh(new THREE.CylinderGeometry(6, 9, 10, 24, 1, true), shade);
      s.position.y = 46;
      grp.add(s);
      const light = new THREE.PointLight('#ffcf7a', 900, 90, 1.6);
      light.position.set(-side * 4, 42, 0);
      grp.add(light);
    } else if (kind === 2) {
      // Bookshelf.
      grp.add(box(10, 60, 36, wood, 0, 30, 0));
      for (let sy = 6; sy < 58; sy += 13) {
        for (let bz = -15; bz < 15; bz += 3.2) {
          const h = 9 + ((bz * 7 + sy) % 3);
          grp.add(box(7, h, 2.6, books[Math.abs(Math.round(bz + sy)) % books.length], -side * 1.6, sy + h / 2, bz, false));
        }
      }
    } else {
      // Potted plant.
      const p = new THREE.Mesh(new THREE.CylinderGeometry(7, 5, 12, 20), pot);
      p.position.y = 6;
      p.castShadow = true;
      grp.add(p);
      for (let l = 0; l < 7; l++) {
        const lf = new THREE.Mesh(new THREE.SphereGeometry(4, 10, 8), leaf);
        lf.scale.set(0.5, 2.2, 1);
        lf.position.set(Math.cos(l) * 3, 18 + (l % 3) * 3, Math.sin(l * 2) * 3);
        lf.rotation.set(Math.sin(l) * 0.6, l, Math.cos(l) * 0.6);
        lf.castShadow = true;
        grp.add(lf);
      }
    }
    g.add(grp);
  }

  // Coffee table straddling the rug, every 210 m: you run under it.
  for (let z = 120; z < L - 120; z += 210) {
    const t = new THREE.Group();
    t.position.z = -z;
    t.add(box(30, 1.6, 18, wood, 0, 13.5, 0));
    for (const lx of [-13, 13]) for (const lz of [-7.5, 7.5]) t.add(box(1.4, 12.7, 1.4, wood, lx, 6.35, lz));
    g.add(t);
  }

  // Far wall: the Smart TV backs up against it.
  g.add(box(100, 75, 1, wallMat, 0, 37.5, -(track.length + 130), false));

  return {
    group: g,
    background: tex.sky('#2a1d14', '#5a4130'),
    fog: new THREE.Fog('#4a3526', 70, 190),
  };
}

// ---------- UFO / beam ----------

function makeUfo(): THREE.Group {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.SphereGeometry(4, 32, 12), std('#b8c0c8', 0.25, { metalness: 0.85 }));
  hull.scale.set(1, 0.22, 1);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.7, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: '#9fe8ff', roughness: 0.05, transmission: 0.6, transparent: true, opacity: 0.8 }));
  dome.position.y = 0.55;
  g.add(hull, dome);
  for (let i = 0; i < 10; i++) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), std('#fff', 0.3, { emissive: i % 2 ? '#7cf' : '#ff6', emissiveIntensity: 2 }));
    const a = (i / 10) * Math.PI * 2;
    l.position.set(Math.cos(a) * 3.6, -0.1, Math.sin(a) * 3.6);
    g.add(l);
  }
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.2, 2.6, 14, 32, 1, true),
    new THREE.MeshBasicMaterial({ color: '#b8f5ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  beam.position.y = -7;
  beam.name = 'beam';
  g.add(beam);
  g.visible = false;
  return g;
}

// ---------- sparkles ----------

class Sparkles {
  readonly group = new THREE.Group();
  private pool: { m: THREE.Mesh; v: THREE.Vector3; life: number }[] = [];
  private geo = new THREE.OctahedronGeometry(0.07, 0);

  constructor(n = 90) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color: '#fff3a8', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.visible = false;
      this.group.add(m);
      this.pool.push({ m, v: new THREE.Vector3(), life: 0 });
    }
  }

  burst(at: THREE.Vector3, count: number, color: THREE.ColorRepresentation, speed = 3) {
    let made = 0;
    for (const p of this.pool) {
      if (p.life > 0) continue;
      p.life = 0.45 + Math.random() * 0.3;
      p.m.position.copy(at);
      p.v.set((Math.random() - 0.5) * 2, Math.random() * 1.4 + 0.2, (Math.random() - 0.5) * 2).multiplyScalar(speed);
      (p.m.material as THREE.MeshBasicMaterial).color.set(color);
      p.m.visible = true;
      p.m.scale.setScalar(0.7 + Math.random() * 1.2);
      if (++made >= count) break;
    }
  }

  update(dt: number) {
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.v.y -= 6 * dt;
      p.m.position.addScaledVector(p.v, dt);
      p.m.rotation.x += dt * 8;
      p.m.rotation.y += dt * 6;
      (p.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, Math.min(1, p.life * 2.5));
      if (p.life <= 0) p.m.visible = false;
    }
  }
}

// ---------- the world ----------

interface Live {
  obj: THREE.Object3D;
  kind: 'obstacle' | 'coin' | 'special';
  ref: PlacedObstacle | PlacedCoin;
  /** Seconds since taken / smashed / posed. */
  goneT: number;
}

export interface Bubble {
  id: number;
  x: number;
  y: number;
  text: string;
  boss?: boolean;
}

export class World {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.1, 500);
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private env: Env | null = null;
  private envKey = '';
  private live = new Map<number, Live>();
  private runner: Runner;
  private ufo = makeUfo();
  private sparkles = new Sparkles();
  private cart: THREE.Group | null = null;
  private tv: THREE.Group | null = null;
  private tvScreen: TvScreen | null = null;
  private chaser: THREE.Group | null = null;
  private chaserX = 0;
  private chaserBack = 30;
  private shake = 0;
  private time = 0;
  private hitFlash = 0;
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private beamT = -1;
  private boostGlow: THREE.Mesh;
  private portrait = false;
  private kick = 0;

  constructor(canvas: HTMLCanvasElement, look: RunnerLook) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    // Something for metal and varnish to reflect (coins, caps, van paint, floorboards).
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();

    this.hemi = new THREE.HemisphereLight('#cfe6ff', '#6b5a3a', 1.1);
    this.sun = new THREE.DirectionalLight('#ffe2b8', 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -22;
    sc.right = 22;
    sc.top = 30;
    sc.bottom = -30;
    sc.near = 1;
    sc.far = 120;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.hemi, this.sun, this.sun.target, this.ufo, this.sparkles.group);

    this.runner = makeRunner(look);
    this.scene.add(this.runner.root);
    this.boostGlow = new THREE.Mesh(
      new THREE.SphereGeometry(1.25, 24, 16),
      new THREE.MeshBasicMaterial({ color: '#ffe680', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.boostGlow.scale.set(0.8, 1.15, 0.8);
    this.runner.root.add(this.boostGlow);
  }

  setLook(look: RunnerLook) {
    this.scene.remove(this.runner.root);
    this.runner = makeRunner(look);
    this.runner.root.add(this.boostGlow);
    this.scene.add(this.runner.root);
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.portrait = w / h < 0.9;
    this.camera.fov = this.portrait ? 78 : 62;
    this.camera.updateProjectionMatrix();
  }

  /** Rebuild scenery and clear items when the stage (or its track) changes. */
  private ensureStage(sim: RunnerSim) {
    const key = `${sim.stageIndex}:${sim.track.obstacles[0]?.id ?? 0}`;
    if (this.envKey === key && this.env) return;
    if (this.env) {
      this.scene.remove(this.env.group);
      this.env.group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    }
    for (const l of this.live.values()) this.scene.remove(l.obj);
    this.live.clear();
    for (const o of [this.cart, this.tv, this.chaser]) if (o) this.scene.remove(o);
    this.cart = this.tv = null;
    this.chaser = sim.stage.setting === 'outdoor' ? makeLateFee() : makeRoboVac();
    this.chaser.visible = false;
    this.scene.add(this.chaser);
    const s = sim.stage;
    this.env = s.setting === 'outdoor' ? residentialEnv(sim.track) : livingEnv(sim.track);
    // The sidewalk route.
    for (const z of sim.track.zones) {
      const len = z.to - z.from;
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(LW - 0.15, len), std('#fff', 0.95, { map: tex.sidewalk() }));
      (strip.material as THREE.MeshStandardMaterial).map!.repeat.set(1, len / 3);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(z.lane * LW, 0.015, -(z.from + len / 2));
      strip.receiveShadow = true;
      this.env.group.add(strip);
      for (const side of [-1, 1]) this.env.group.add(box(0.12, 0.1, len, std('#b6b1a6'), z.lane * LW + side * (LW / 2 - 0.05), 0.05, -(z.from + len / 2), false));
    }
    this.envKey = key;
    this.scene.add(this.env.group);
    this.scene.background = this.env.background;
    this.scene.fog = this.env.fog;
    if (s.setting === 'outdoor') {
      this.sun.color.set('#ffe2b8');
      this.sun.intensity = 2.6;
      this.hemi.color.set('#cfe6ff');
      this.hemi.groundColor.set('#6b5a3a');
      this.hemi.intensity = 1.1;
    } else {
      this.sun.color.set('#ffd9a0');
      this.sun.intensity = 1.9;
      this.hemi.color.set('#ffdcb0');
      this.hemi.groundColor.set('#3a2618');
      this.hemi.intensity = 0.7;
      this.tvScreen = new TvScreen();
      this.tv = makeBossTv(this.tvScreen);
      this.scene.add(this.tv);
    }
    if (s.boss === 'salesman') {
      this.cart = makeGolfCart();
      this.cart.visible = false;
      this.scene.add(this.cart);
    }
    this.ufo.visible = false;
  }

  /** Reset per-run visuals (retry / restart). */
  resetStage() {
    this.envKey = '';
    this.beamT = -1;
  }

  onHit() {
    this.shake = 0.5;
    this.hitFlash = 1;
    this.kick = 1;
  }

  onBeam() {
    this.beamT = 0;
  }

  /** Sparkle burst at a track position. */
  sparkle(lane: number, z: number, y: number, big = false) {
    this.sparkles.burst(new THREE.Vector3(lane * LW, 0.7 + y, -z), big ? 40 : 10, big ? '#ffe680' : '#fff3a8', big ? 5 : 3);
  }

  stompBurst(sim: RunnerSim) {
    this.sparkles.burst(new THREE.Vector3(sim.x, sim.y, -sim.d - 0.5), 24, '#ffffff', 4);
    this.kick = 0.5;
  }

  private addLive(id: number, obj: THREE.Object3D, kind: Live['kind'], ref: Live['ref']) {
    this.scene.add(obj);
    this.live.set(id, { obj, kind, ref, goneT: 0 });
  }

  private syncItems(sim: RunnerSim, dt: number) {
    const d = sim.d;
    const indoor = sim.stage.setting === 'indoor';
    const consider = (o: PlacedObstacle) => {
      if (o.z + o.len < d - VIEW_BEHIND || o.z > d + VIEW_AHEAD || this.live.has(o.id)) return;
      this.addLive(o.id, makeObstacle(o.kind, o.len), 'obstacle', o);
    };
    for (const o of sim.track.obstacles) {
      if (o.z > d + VIEW_AHEAD) break;
      consider(o);
    }
    for (const o of sim.dyn) consider(o);
    for (const c of sim.track.coins) {
      if (c.z > d + VIEW_AHEAD) break;
      if (c.z < d - 3 || c.taken || this.live.has(c.id)) continue;
      const obj = indoor ? makeCap() : makeCoin();
      obj.position.set(c.lane * LW, 0.7 + c.y, -c.z);
      this.addLive(c.id, obj, 'coin', c);
    }
    for (const c of sim.track.specials) {
      if (c.z > d + VIEW_AHEAD) break;
      if (c.z < d - 3 || c.taken || this.live.has(c.id)) continue;
      const obj = makeSpecial(sim.stage.specialKind);
      obj.position.set(c.lane * LW, 0.7 + c.y, -c.z);
      this.addLive(c.id, obj, 'special', c);
    }

    const t = this.time;
    for (const [id, l] of this.live) {
      let remove = false;
      if (l.kind !== 'obstacle') {
        const c = l.ref as PlacedCoin;
        l.obj.rotation.y = t * (l.kind === 'special' ? 1.6 : 3) + c.z * 0.4;
        if (l.kind === 'special' && !c.taken) {
          l.obj.position.y = 0.7 + c.y + Math.sin(t * 3) * 0.12;
          l.obj.traverse((m) => {
            if (m.userData.halo) m.scale.setScalar(1 + Math.sin(t * 6) * 0.12);
          });
        }
        if (c.taken) {
          l.goneT += dt;
          l.obj.position.y += dt * 6;
          l.obj.position.x += (sim.x - l.obj.position.x) * Math.min(1, dt * 10);
          l.obj.scale.setScalar(Math.max(0.01, 1 - l.goneT * 4));
          remove = l.goneT > 0.25;
        }
        remove ||= c.z < d - 3 && !c.taken;
      } else {
        const o = l.ref as PlacedObstacle;
        l.obj.position.set(o.x, o.base, -o.z);
        this.animateObstacle(l, o, o.z - d, dt);
        remove = o.z + o.len < d - VIEW_BEHIND || (o.smashed && l.goneT > 2) || (o.vz !== 0 && !sim.dyn.includes(o));
      }
      if (remove) {
        this.scene.remove(l.obj);
        this.live.delete(id);
      }
    }
  }

  private animateObstacle(l: Live, o: PlacedObstacle, gap: number, dt: number) {
    const t = this.time;
    const u = l.obj.userData;
    l.obj.traverse((m) => {
      if (m.userData.flutter) m.rotation.x = Math.sin(t * 3 + o.z) * 0.12;
      if (m.userData.bob) m.position.y = m.userData.bob + Math.sin(t * 2.4 + o.z) * 0.06;
      if (m.userData.hazards) for (const h of m.userData.hazards as THREE.Mesh[]) h.visible = Math.floor(t * 2.5) % 2 === 0;
      if (m.userData.notes) {
        // "Sorry we missed you" notes peel off the roof and flutter away as you come close.
        const k = THREE.MathUtils.clamp((30 - gap) / 20, 0, 1);
        for (const n of m.userData.notes as THREE.Mesh[]) {
          const s = n.userData.seed as number;
          const home = n.userData.home as THREE.Vector3;
          n.position.set(home.x + Math.sin(t * 2 + s) * k * 1.5 + k * (s % 2 ? 2.5 : -2.5), home.y + k * (2 + (s % 3)), home.z + k * 3);
          n.rotation.set(-Math.PI / 2 + k * Math.sin(t * 5 + s) * 1.2, k * t * 2, k * Math.cos(t * 4 + s));
        }
      }
      if (m.userData.arcs) for (const [i, a] of (m.userData.arcs as THREE.Mesh[]).entries()) a.scale.y = 1 + Math.sin(t * 9 + i * 2) * 0.05;
    });
    if (u.dog) {
      const dog = u.dog as THREE.Group;
      const moving = Math.abs(o.x - o.lane * LW) > 0.05;
      (dog.userData.tail as THREE.Mesh).rotation.z = Math.sin(t * 22) * 0.6;
      dog.rotation.y = moving ? Math.sign(o.lane * LW - o.x) * Math.PI * 0.5 : 0;
      (dog.userData.legs as THREE.Mesh[]).forEach((leg, i) => (leg.rotation.x = moving ? Math.sin(t * 18 + i * Math.PI) * 0.7 : 0));
      dog.position.y = moving ? Math.abs(Math.sin(t * 18)) * 0.08 : Math.abs(Math.sin(t * 9)) * 0.05;
    }
    const person = u.person as THREE.Group | undefined;
    if (person && o.kind === 'zombie' && !o.smashed) {
      person.rotation.y = Math.sin(t * 1.3 + o.z) * 0.25;
      person.position.y = Math.abs(Math.sin(t * 3 + o.z)) * 0.03;
    }
    if (o.posed) {
      // Steps aside, waving.
      l.goneT += dt;
      const k = Math.min(1, l.goneT * 2);
      if (person) {
        person.position.x = (o.lane >= 0 ? 1 : -1) * k * 1.6;
        person.rotation.y = (o.lane >= 0 ? 1 : -1) * k * 0.9;
        const wave = person.userData.wave as THREE.Mesh | undefined;
        if (wave) wave.rotation.z = -0.2 + Math.sin(t * 12) * 0.4;
      }
    } else if (o.smashed) {
      l.goneT += dt;
      if (o.kind === 'zombie' && person) {
        // Stomped: flat on the ground, phone still glowing.
        person.rotation.x = Math.max(-Math.PI / 2, person.rotation.x - dt * 9);
      } else {
        l.obj.position.y = o.base + l.goneT * (8 - l.goneT * 10);
        l.obj.position.x += (o.lane >= 0 ? 1 : -1) * l.goneT * 6;
        l.obj.rotation.z = l.goneT * 6;
        l.obj.rotation.x = l.goneT * 4;
      }
    } else if (o.hit) {
      l.goneT += dt;
      l.obj.rotation.z = Math.sin(l.goneT * 30) * 0.08 * Math.max(0, 1 - l.goneT * 2);
    }
  }

  private renderBosses(sim: RunnerSim) {
    const b = sim.boss;
    if (this.cart) {
      const sb = b instanceof SalesmanBoss ? b : null;
      this.cart.visible = !!sb && sb.gap < 120;
      if (sb) {
        this.cart.position.set(sb.x, Math.abs(Math.sin(this.time * 14)) * 0.03, -(sim.d + sb.gap));
        this.cart.rotation.y = sb.spin;
        const sales = this.cart.userData.salesman as THREE.Object3D;
        const pitching = sb.state === 'pitch' || sb.state === 'slow';
        sales.rotation.z = pitching ? Math.sin(this.time * 10) * 0.08 : 0;
        (this.cart.userData.board as THREE.Mesh).position.z = pitching ? 0.35 : 0.1;
      }
    }
    if (this.tv && this.tvScreen) {
      const tb = b instanceof SmartTvBoss ? b : null;
      const z = tb ? sim.d + tb.gap : sim.track.bossStart + 70;
      this.tv.position.set(tb ? Math.sin(this.time * 0.7) * 1.5 : 0, 0, -z);
      this.tv.rotation.z = tb ? tb.glitch * Math.sin(this.time * 60) * 0.03 : 0;
      this.tvScreen.draw(tb ? tb.screen : 'ARE YOU STILL WATCHING?', tb?.glitch ?? 0, tb?.hp ?? 3, tb?.maxHp ?? 3);
      (this.tv.userData.light as THREE.PointLight).intensity = tb && !tb.screen ? 0 : 2500;
    }
  }

  /** The chaser closes in after a stumble and falls back with clean running. */
  private renderChaser(sim: RunnerSim, dt: number) {
    const c = this.chaser;
    if (!c) return;
    const outdoor = sim.stage.setting === 'outdoor';
    const far = outdoor ? 16 : 20;
    const near = outdoor ? 2.2 : 4.4;
    const want = sim.caughtT > 0 ? (outdoor ? 0.6 : 2.2) : sim.chase > 0 ? near + (far - near) * (1 - sim.chase) : 40;
    // Bursts in fast from behind the camera, then hangs on; drifts back as the chase cools.
    const rate = want < this.chaserBack ? (sim.caughtT > 0 ? 12 : 7) : 1.5;
    this.chaserBack += (want - this.chaserBack) * Math.min(1, dt * rate);
    // Half a lane to the side (outdoors) so it never hides the runner.
    const side = outdoor && sim.caughtT <= 0 ? (sim.x <= 0 ? 1.25 : -1.25) : 0;
    this.chaserX += (sim.x + side - this.chaserX) * Math.min(1, dt * 4);
    c.visible = this.chaserBack < 30 && sim.phase !== 'beam';
    if (!c.visible) return;
    c.position.set(this.chaserX, 0, -sim.d + this.chaserBack);
    const t = this.time;
    const u = c.userData;
    if (outdoor) {
      const body = u.body as THREE.Group;
      body.position.y = 1.0 + Math.abs(Math.sin(t * 12)) * 0.12;
      body.rotation.z = Math.sin(t * 6) * 0.08;
      (u.legs as THREE.Mesh[]).forEach((l, i) => (l.rotation.x = Math.sin(t * 12 + i * Math.PI) * 0.8));
      (u.arms as THREE.Mesh[]).forEach((a, i) => {
        a.rotation.x = sim.caughtT > 0 ? -2.2 : -1.4 + Math.sin(t * 10 + i) * 0.4;
        a.rotation.z = (i ? -1 : 1) * 0.3;
      });
    } else {
      for (const b of u.brushes as THREE.Group[]) b.rotation.y += dt * 25;
      c.rotation.y = Math.sin(t * 2) * 0.15;
      ((u.eye as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity = 1.5 + Math.sin(t * 8);
    }
  }

  /** Screen positions (CSS %) for speech bubbles: set pieces ahead and the boss. */
  bubbles(sim: RunnerSim): Bubble[] {
    const out: Bubble[] = [];
    const v = new THREE.Vector3();
    const push = (id: number, x: number, y: number, z: number, text: string, boss = false) => {
      v.set(x, y, -z).project(this.camera);
      if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) return;
      out.push({ id, x: ((v.x + 1) / 2) * 100, y: ((1 - v.y) / 2) * 100, text, boss });
    };
    for (const o of sim.track.obstacles) {
      const gap = o.z - sim.d;
      if (gap > 34) break;
      if (gap < 5 || !o.def.bubble || o.hit || o.smashed || o.posed) continue;
      const lines = o.def.bubble;
      push(o.id, o.x, o.kind === 'dog' ? 1.3 : 2.6, o.z, lines[o.id % lines.length]);
    }
    const b = sim.boss;
    if (b?.say) {
      if (b.kind === 'salesman' && this.cart?.visible) push(-1, this.cart.position.x, 2.6, -this.cart.position.z, b.say, true);
      if (b.kind === 'tv' && this.tv) push(-2, this.tv.position.x, 40, -this.tv.position.z, b.say, true);
    }
    return out;
  }

  render(sim: RunnerSim, dt: number, paused: boolean) {
    if (!paused) this.time += dt;
    this.ensureStage(sim);
    if (!paused) {
      this.syncItems(sim, dt);
      this.sparkles.update(dt);
    }
    this.renderBosses(sim);
    this.renderChaser(sim, paused ? 0 : dt);
    const d = sim.d;

    // Runner.
    const r = this.runner.root;
    let scale = 1;
    let lift = 0;
    let spin = 0;
    if (sim.phase === 'beam' && this.beamT >= 0) {
      if (!paused) this.beamT += dt;
      const t = this.beamT;
      const u = this.ufo;
      u.visible = true;
      const arrive = THREE.MathUtils.smoothstep(t, 0, 1.3);
      u.position.set(sim.x, 10.5 + (1 - arrive) * 8, -d - 1.5 - (1 - arrive) * 40);
      u.rotation.y = this.time * 1.5;
      const beam = u.getObjectByName('beam') as THREE.Mesh;
      (beam.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.smoothstep(t, 1.0, 1.6) * 0.3 * (0.85 + 0.15 * Math.sin(this.time * 20));
      beam.position.y = -5.4;
      beam.scale.set(0.8, 0.75, 0.8);
      const pull = THREE.MathUtils.smoothstep(t, 1.4, 3.2);
      lift = pull * 4.2;
      scale = 1 - pull * 0.88;
      spin = pull * 9;
    } else if (this.ufo.visible && sim.phase !== 'beam') {
      this.ufo.visible = false;
    }
    r.position.set(sim.x, sim.y + lift, -d);
    // Squash on a hit (the bump), stretch in the air.
    if (!paused) this.kick = Math.max(0, this.kick - dt * 3);
    const air = sim.grounded ? 0 : Math.min(1, Math.abs(sim.vy) / 12);
    r.scale.set(scale * (1 + this.kick * 0.15 - air * 0.04), scale * (1 - this.kick * 0.18 + air * 0.06), scale);
    r.rotation.y = spin + (sim.x - sim.lane * LW) * 0.12;
    r.rotation.x = this.kick * 0.25;
    if (!paused) {
      this.runner.animate(dt, {
        speed: sim.phase === 'running' || sim.phase === 'beam' ? sim.speed : 0,
        grounded: sim.grounded || sim.phase === 'countdown',
        crouching: sim.crouching,
        vy: sim.vy,
        grinding: sim.grinding,
      });
      if (sim.grinding && Math.random() < 0.7) this.sparkles.burst(new THREE.Vector3(sim.x, sim.y + 0.05, -d + 0.2), 2, '#ffb347', 2.5);
    }
    r.visible = !(sim.invulnT > 0 && Math.floor(this.time * 16) % 3 === 0);
    (this.boostGlow.material as THREE.MeshBasicMaterial).opacity = sim.boosting ? 0.1 + 0.05 * Math.sin(this.time * 18) : 0;
    this.boostGlow.position.y = sim.crouching ? 0.5 : 0.95;

    // Camera: behind and above; wider in portrait, while beaming, in boss fights and at speed.
    const beaming = sim.phase === 'beam' ? THREE.MathUtils.smoothstep(this.beamT, 0, 1.2) : 0;
    const bossBack = sim.boss && !sim.boss.done ? 1.2 : 0;
    const back = (this.portrait ? 7.8 : 6.4) + beaming * 5 + bossBack;
    const up = (this.portrait ? 3.9 : 3.2) + beaming * 1.5 + bossBack * 0.4;
    const target = new THREE.Vector3(sim.x * 0.55, up + sim.y * 0.45 + lift * 0.5, -d + back);
    const look = new THREE.Vector3(sim.x * 0.65, 1.3 + sim.y * 0.35 + lift * 0.5, -d - 9);
    if (this.camPos.lengthSq() === 0 || Math.abs(this.camPos.z - target.z) > 30) {
      this.camPos.copy(target);
      this.camLook.copy(look);
    }
    const k = Math.min(1, dt * 9);
    this.camPos.lerp(target, k);
    this.camLook.lerp(look, k);
    this.camera.position.copy(this.camPos);
    if (this.shake > 0 && !paused) {
      this.shake = Math.max(0, this.shake - dt);
      const a = this.shake * 0.7;
      this.camera.position.x += (Math.random() - 0.5) * a;
      this.camera.position.y += (Math.random() - 0.5) * a;
    }
    this.camera.lookAt(this.camLook);
    const baseFov = this.portrait ? 78 : 62;
    const speedOver = Math.max(0, sim.speed / sim.stage.baseSpeed - 1);
    const want = baseFov + (sim.boosting ? 12 : 0) + Math.min(10, speedOver * 14);
    if (Math.abs(this.camera.fov - want) > 0.05) {
      this.camera.fov += (want - this.camera.fov) * Math.min(1, dt * 4);
      this.camera.updateProjectionMatrix();
    }

    // Shadow camera follows the runner.
    const indoor = sim.stage.setting === 'indoor';
    this.sun.position.set(sim.x + (indoor ? 30 : -25), indoor ? 45 : 32, -d - 10 + (indoor ? 10 : -18));
    this.sun.target.position.set(sim.x, 0, -d - 14);
    if (!paused) this.hitFlash = Math.max(0, this.hitFlash - dt * 3);

    this.renderer.render(this.scene, this.camera);
  }

  get hitAmount() {
    return this.hitFlash;
  }

  get beamTime() {
    return this.beamT;
  }
}
