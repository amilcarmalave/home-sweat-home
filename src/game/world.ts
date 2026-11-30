import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { makeCap, makeCoin, makeRunner, makeSalesman, tex, type Runner, type RunnerLook } from './art';
import type { KindId, PlacedCoin, PlacedObstacle, StageDef } from './content';
import { TUNE, type RunnerSim } from './sim';

const LW = TUNE.laneW;
const VIEW_AHEAD = 140;
const VIEW_BEHIND = 12;

const std = (color: THREE.ColorRepresentation, roughness = 0.8, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, ...extra });

function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = h / 2, z = 0, shadow = true): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

// ---------- obstacle meshes (local origin: lane center, near edge at z=0, extends to -len) ----------

const obstacleMats = {
  cardboard: std('#b98a55', 0.9),
  tape: std('#d8c39a', 0.6),
  sticky: std('#ffe25a', 0.85),
  binBlue: std('#2e6fb5', 0.5),
  binGreen: std('#2f7d46', 0.5),
  binLid: std('#222', 0.5),
  vanBody: std('#f3f1ea', 0.25, { metalness: 0.1 }),
  vanStripe: std('#6b4a2b', 0.4),
  tire: std('#141414', 0.9),
  glass: std('#1e2a36', 0.1, { metalness: 0.5 }),
  brake: std('#c21d1d', 0.4, { emissive: '#ff2a2a', emissiveIntensity: 0.6 }),
  cable: std('#f4f4f4', 0.35),
  plug: std('#d9d9d9', 0.3, { metalness: 0.6 }),
  remote: std('#1b1c20', 0.45),
  buttonR: std('#d33', 0.4),
  buttonG: std('#3a3', 0.4),
  buttonGrey: std('#777', 0.5),
  mug: new THREE.MeshPhysicalMaterial({ color: '#e9e3d6', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 }),
  coffee: std('#3b2314', 0.15),
  book: [std('#2c5d8f', 0.7), std('#f2ead8', 0.9), std('#b03a2e', 0.7)],
};

let noteTex: THREE.Texture | null = null;
let popupTexs: THREE.Texture[] = [];
let vanLogo: THREE.Texture | null = null;

function makeObstacle(kind: KindId, len: number): THREE.Object3D {
  const g = new THREE.Group();
  const M = obstacleMats;
  switch (kind) {
    case 'van': {
      vanLogo ??= tex.sign(['PARCELZ', 'we tried!'], '#f3f1ea', '#6b4a2b', 512, 256);
      const body = box(2.0, 1.15, len - 1.2, M.vanBody, 0, 0.3 + 0.575, -(len - 1.2) / 2);
      const cab = box(1.95, 0.9, 1.3, M.vanBody, 0, 0.3 + 0.45, -(len - 0.65));
      const wind = box(1.8, 0.45, 0.05, M.glass, 0, 1.0, -len - 0.01, false);
      const stripe = box(2.02, 0.16, len - 1.3, M.vanStripe, 0, 0.75, -(len - 1.2) / 2, false);
      const logo = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.85), std('#fff', 0.5, { map: vanLogo }));
      logo.position.set(0, 0.95, 0.011);
      const lights = [-0.85, 0.85].map((x) => box(0.16, 0.22, 0.04, M.brake, x, 0.65, 0.02, false));
      g.add(body, cab, wind, stripe, logo, ...lights);
      for (const z of [-1.1, -(len - 1.1)]) {
        for (const x of [-0.95, 0.95]) {
          const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 18), M.tire);
          w.rotation.z = Math.PI / 2;
          w.position.set(x, 0.32, z);
          w.castShadow = true;
          g.add(w);
        }
      }
      break;
    }
    case 'boxes': {
      const sizes: [number, number, number, number, number][] = [
        [0.9, 0.5, 0.8, -0.4, 0],
        [0.8, 0.5, 0.8, 0.45, -0.1],
        [0.6, 0.25, 0.55, 0.0, 0.5],
      ];
      for (const [w, h, d, x, y] of sizes) {
        const b = box(w, h, d, M.cardboard, x, y + h / 2, -0.55);
        b.add(box(w + 0.01, 0.06, d * 0.25, M.tape, 0, h / 2 - 0.02, 0, false));
        g.add(b);
      }
      const n = box(0.28, 0.28, 0.01, M.sticky, -0.4, 0.3, -0.14, false);
      g.add(n);
      break;
    }
    case 'bins': {
      for (const [x, mat] of [[-0.45, M.binBlue], [0.45, M.binGreen]] as const) {
        const b = box(0.7, 0.85, 0.75, mat, x, 0.425, -0.45);
        const lid = box(0.76, 0.1, 0.82, M.binLid, x, 0.9, -0.45);
        g.add(b, lid);
      }
      break;
    }
    case 'note': {
      noteTex ??= tex.sign(['Sorry we', 'missed you!', 'we left it… somewhere'], '#ffe25a', '#3a3320', 512, 512);
      const n = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.6), std('#fff', 0.9, { map: noteTex, side: THREE.DoubleSide }));
      n.position.y = 1.15 + 0.85;
      n.castShadow = true;
      n.userData.flutter = true;
      g.add(n);
      break;
    }
    case 'salesman': {
      const s = makeSalesman();
      s.position.z = -0.4;
      s.userData.popOut = true;
      g.add(s);
      break;
    }
    case 'cable': {
      const pts = [-1.1, -0.5, 0, 0.5, 1.1].map((x, i) => new THREE.Vector3(x, 0.28 + (i % 2 ? 0.04 : -0.02), -0.25 + (i % 2 ? 0.08 : -0.05)));
      const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.17, 10), M.cable);
      t.castShadow = true;
      g.add(t);
      break;
    }
    case 'popup': {
      if (!popupTexs.length) {
        popupTexs = [
          tex.sign(['YOU WON!!', 'a free phone*', '*not really'], '#ff3d7f', '#fff', 512, 384, true),
          tex.sign(['HOT SINGLE', 'SOCKS NEAR YOU', 'click here'], '#4a2cff', '#ffe25a', 512, 384, true),
          tex.sign(['ALLOW', 'COOKIES?', 'all of them'], '#11a36b', '#fff', 512, 384, true),
        ];
      }
      const t = popupTexs[(Math.random() * popupTexs.length) | 0];
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.95, 1.4, 0.08), [
        std('#ddd'), std('#ddd'), std('#ddd'), std('#ddd'),
        std('#fff', 0.4, { map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.75 }),
        std('#ddd'),
      ]);
      p.position.set(0, 1.1 + 0.7 + 0.04, -0.15);
      p.castShadow = true;
      p.userData.bob = true;
      g.add(p);
      break;
    }
    case 'remote': {
      const r = box(1.5, 0.65, len, M.remote, 0, 0.325, -len / 2);
      g.add(r);
      const btn = (x: number, z: number, mat: THREE.Material, rad = 0.1) => {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, 0.06, 14), mat);
        b.position.set(x, 0.68, z);
        g.add(b);
      };
      btn(-0.45, -0.7, M.buttonR, 0.13);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) btn(-0.4 + j * 0.4, -2.2 - i * 0.45, M.buttonGrey);
      btn(0.4, -0.7, M.buttonG, 0.13);
      break;
    }
    case 'mug': {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.15, 3.2, 36), M.mug);
      m.position.set(0, 1.6, -len / 2);
      m.castShadow = true;
      const c = new THREE.Mesh(new THREE.CircleGeometry(1.12, 32), M.coffee);
      c.rotation.x = -Math.PI / 2;
      c.position.set(0, 3.05, -len / 2);
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.2, 12, 24, Math.PI * 1.2), M.mug);
      h.position.set(1.15, 1.7, -len / 2);
      h.rotation.z = -Math.PI * 0.6;
      h.castShadow = true;
      g.add(m, c, h);
      break;
    }
    case 'book': {
      const cover = M.book[(Math.random() * 3) | 0];
      g.add(box(1.9, 0.08, len, cover, 0, 0.66, -len / 2), box(1.85, 0.56, len - 0.06, M.book[1], 0, 0.34, -len / 2), box(1.9, 0.08, len, cover, 0, 0.04, -len / 2));
      break;
    }
  }
  return g;
}

// ---------- environments ----------

interface Env {
  group: THREE.Group;
  background: THREE.Texture;
  fog: THREE.Fog;
  update?(d: number, t: number): void;
}

const HOUSE_COLORS = ['#c9d6df', '#e8d8b8', '#b9cfb0', '#e6c3b3', '#d8d0e6', '#f0e6c8'];

function residentialEnv(stage: StageDef): Env {
  const g = new THREE.Group();
  const L = stage.length + 260;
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

function livingEnv(stage: StageDef): Env {
  const g = new THREE.Group();
  const L = stage.length + 120;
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

  // Far wall with the Smart TV (the boss waits here).
  const endZ = -(stage.length + 40);
  g.add(box(100, 75, 1, wallMat, 0, 37.5, endZ, false));
  const tvTex = tex.sign(['ARE YOU STILL', 'WATCHING?', '[ yes ]  [ also yes ]'], '#0d1a3a', '#9fd3ff', 1024, 576);
  const tv = box(40, 23, 1.2, std('#0a0a0c', 0.3), 0, 26, endZ + 1);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(38, 21), std('#fff', 0.2, { map: tvTex, emissive: '#ffffff', emissiveMap: tvTex, emissiveIntensity: 1 }));
  screen.position.set(0, 26, endZ + 1.65);
  const tvLight = new THREE.PointLight('#6fb6ff', 2500, 120, 1.4);
  tvLight.position.set(0, 20, endZ + 12);
  g.add(tv, screen, tvLight);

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

// ---------- the world ----------

interface Live {
  obj: THREE.Object3D;
  kind: 'obstacle' | 'coin';
  ref: PlacedObstacle | PlacedCoin;
  /** Seconds since taken / smashed. */
  goneT: number;
}

export class World {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.1, 400);
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private env: Env | null = null;
  private envStage = -1;
  private live = new Map<number, Live>();
  private runner: Runner;
  private ufo = makeUfo();
  private shake = 0;
  private time = 0;
  private hitFlash = 0;
  private camPos = new THREE.Vector3();
  private beamT = -1;
  private boostGlow: THREE.Mesh;
  private camLook = new THREE.Vector3();
  private portrait = false;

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
    this.scene.add(this.hemi, this.sun, this.sun.target, this.ufo);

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

  /** Rebuild scenery and clear items when the stage changes. */
  private ensureStage(sim: RunnerSim) {
    if (this.envStage === sim.stageIndex && this.env) return;
    if (this.env) {
      this.scene.remove(this.env.group);
      this.env.group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    }
    for (const l of this.live.values()) this.scene.remove(l.obj);
    this.live.clear();
    const s = sim.stage;
    this.env = s.setting === 'outdoor' ? residentialEnv(s) : livingEnv(s);
    this.envStage = sim.stageIndex;
    this.scene.add(this.env.group);
    this.scene.background = this.env.background;
    this.scene.fog = this.env.fog;
    if (s.setting === 'outdoor') {
      // Low late-afternoon sun from the left-front.
      this.sun.color.set('#ffe2b8');
      this.sun.intensity = 2.6;
      this.hemi.color.set('#cfe6ff');
      this.hemi.groundColor.set('#6b5a3a');
      this.hemi.intensity = 1.1;
    } else {
      // Window light from the right, warm and dim.
      this.sun.color.set('#ffd9a0');
      this.sun.intensity = 1.9;
      this.hemi.color.set('#ffdcb0');
      this.hemi.groundColor.set('#3a2618');
      this.hemi.intensity = 0.7;
    }
    this.ufo.visible = false;
  }

  /** Reset per-run visuals (retry / restart). */
  resetStage() {
    this.envStage = -1;
    this.beamT = -1;
  }

  onHit() {
    this.shake = 0.45;
    this.hitFlash = 1;
  }

  onBeam() {
    this.beamT = 0;
  }

  private syncItems(sim: RunnerSim, dt: number) {
    const d = sim.d;
    const indoor = sim.stage.setting === 'indoor';
    for (const o of sim.track.obstacles) {
      if (o.z + o.def.len < d - VIEW_BEHIND || o.z > d + VIEW_AHEAD) continue;
      if (!this.live.has(o.id)) {
        const obj = makeObstacle(o.kind, o.def.len);
        obj.position.set(o.lane * LW, 0, -o.z);
        this.scene.add(obj);
        this.live.set(o.id, { obj, kind: 'obstacle', ref: o, goneT: 0 });
      }
    }
    for (const c of sim.track.coins) {
      if (c.z < d - 3 || c.z > d + VIEW_AHEAD) continue;
      if (!this.live.has(c.id) && !c.taken) {
        const obj = indoor ? makeCap() : makeCoin();
        obj.position.set(c.lane * LW, 0.7 + c.y, -c.z);
        this.scene.add(obj);
        this.live.set(c.id, { obj, kind: 'coin', ref: c, goneT: 0 });
      }
    }
    for (const [id, l] of this.live) {
      const ref = l.ref;
      const z = ref.z;
      const far = z + (l.kind === 'obstacle' ? (ref as PlacedObstacle).def.len : 0) < d - (l.kind === 'coin' ? 3 : VIEW_BEHIND);
      if (l.kind === 'coin') {
        const c = ref as PlacedCoin;
        l.obj.rotation.y = this.time * 3 + c.z * 0.4;
        if (c.taken) {
          l.goneT += dt;
          l.obj.position.y += dt * 6;
          l.obj.position.x += (sim.x - l.obj.position.x) * Math.min(1, dt * 10);
          l.obj.scale.setScalar(Math.max(0.01, 1 - l.goneT * 4));
          if (l.goneT > 0.25) {
            this.scene.remove(l.obj);
            this.live.delete(id);
          }
          continue;
        }
      } else {
        const o = ref as PlacedObstacle;
        l.obj.traverse((m) => {
          if (m.userData.flutter) m.rotation.x = Math.sin(this.time * 3 + o.z) * 0.12;
          if (m.userData.bob) m.position.y = 1.84 + Math.sin(this.time * 2.4 + o.z) * 0.06;
          if (m.userData.popOut) {
            // Bursts out of the hedge as you approach; fully in lane ≥ 1.5 s before you arrive.
            const gap = o.z - d;
            const f = THREE.MathUtils.clamp((40 - gap) / 14, 0, 1);
            const side = o.lane === 0 ? 1 : Math.sign(o.lane);
            m.position.x = side * (1 - f) * 6.5;
          }
        });
        if (o.smashed) {
          l.goneT += dt;
          l.obj.position.y += dt * (8 - l.goneT * 20);
          l.obj.position.x += dt * (o.lane >= 0 ? 6 : -6);
          l.obj.rotation.z += dt * 6;
          l.obj.rotation.x += dt * 4;
        } else if (o.hit) {
          l.goneT += dt;
          l.obj.rotation.z = Math.sin(l.goneT * 30) * 0.08 * Math.max(0, 1 - l.goneT * 2);
        }
      }
      if (far || (l.kind === 'obstacle' && (ref as PlacedObstacle).smashed && l.goneT > 1.5)) {
        this.scene.remove(l.obj);
        this.live.delete(id);
      }
    }
  }

  render(sim: RunnerSim, dt: number, paused: boolean) {
    if (!paused) this.time += dt;
    this.ensureStage(sim);
    if (!paused) this.syncItems(sim, dt);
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
    r.scale.setScalar(scale);
    r.rotation.y = spin + (sim.x - sim.lane * LW) * 0.12;
    if (!paused) {
      this.runner.animate(dt, {
        speed: sim.phase === 'running' || sim.phase === 'beam' ? sim.speed : 0,
        grounded: sim.grounded || sim.phase === 'countdown',
        crouching: sim.crouching,
        vy: sim.vy,
      });
    }
    // Invulnerable blink, boost glow.
    r.visible = !(sim.invulnT > 0 && Math.floor(this.time * 14) % 2 === 0);
    (this.boostGlow.material as THREE.MeshBasicMaterial).opacity = sim.boosting ? 0.1 + 0.05 * Math.sin(this.time * 18) : 0;
    this.boostGlow.position.y = sim.crouching ? 0.5 : 0.95;

    // Camera: behind and above, slight follow on x; wider in portrait.
    const beaming = sim.phase === 'beam' ? THREE.MathUtils.smoothstep(this.beamT, 0, 1.2) : 0;
    const back = (this.portrait ? 7.8 : 6.4) + beaming * 5;
    const up = (this.portrait ? 3.9 : 3.2) + beaming * 1.5;
    const target = new THREE.Vector3(sim.x * 0.55, up + sim.y * 0.45, -d + back);
    if (sim.phase === 'beam') target.y += lift * 0.5;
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
      const a = this.shake * 0.5;
      this.camera.position.x += (Math.random() - 0.5) * a;
      this.camera.position.y += (Math.random() - 0.5) * a;
    }
    this.camera.lookAt(this.camLook);
    const fovBoost = sim.boosting ? 8 : 0;
    const baseFov = this.portrait ? 78 : 62;
    const want = baseFov + fovBoost + sim.effort * 4;
    if (Math.abs(this.camera.fov - want) > 0.05) {
      this.camera.fov += (want - this.camera.fov) * Math.min(1, dt * 4);
      this.camera.updateProjectionMatrix();
    }

    // Shadow camera follows the runner.
    const indoor = sim.stage.setting === 'indoor';
    this.sun.position.set(sim.x + (indoor ? 30 : -25), indoor ? 45 : 32, -d - 10 + (indoor ? 10 : -18));
    this.sun.target.position.set(sim.x, 0, -d - 14);
    this.hitFlash = Math.max(0, this.hitFlash - dt * 3);

    this.renderer.render(this.scene, this.camera);
  }

  get hitAmount() {
    return this.hitFlash;
  }

  get beamTime() {
    return this.beamT;
  }
}
