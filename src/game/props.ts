import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { makeSalesman, tex } from './art';
import { hasModel, model, pick } from './assets';
import type { KindId, SpecialKind } from './content';

/**
 * Set-piece meshes. Local origin: lane centre on the floor, the near edge at
 * z = 0, depth extending toward -z (the direction of travel). Primitives and
 * generated textures only, as placeholders for CC0 models.
 */

export const std = (color: THREE.ColorRepresentation, roughness = 0.8, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, ...extra });

export function box(w: number, h: number, d: number, mat: THREE.Material | THREE.Material[], x = 0, y = h / 2, z = 0, shadow = true): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

function cap(r: number, len: number, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 5, 10), mat);
  m.castShadow = true;
  return m;
}

const M = {
  cardboard: std('#b98a55', 0.9),
  tape: std('#d8c39a', 0.6),
  sticky: std('#ffe25a', 0.85),
  binBlue: std('#2e6fb5', 0.5),
  binGreen: std('#2f7d46', 0.5),
  binLid: std('#222', 0.5),
  vanBody: std('#f3f1ea', 0.25, { metalness: 0.1 }),
  vanStripe: std('#6b4a2b', 0.4),
  carBody: std('#c8483a', 0.22, { metalness: 0.35 }),
  tire: std('#141414', 0.9),
  glass: std('#1e2a36', 0.1, { metalness: 0.5 }),
  brake: std('#c21d1d', 0.4, { emissive: '#ff2a2a', emissiveIntensity: 0.6 }),
  cable: std('#f4f4f4', 0.35),
  remote: std('#1b1c20', 0.45),
  buttonR: std('#d33', 0.4),
  buttonG: std('#3a3', 0.4),
  buttonGrey: std('#777', 0.5),
  mug: new THREE.MeshPhysicalMaterial({ color: '#e9e3d6', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 }),
  coffee: std('#3b2314', 0.15),
  books: [std('#2c5d8f', 0.7), std('#b03a2e', 0.7), std('#d9a441', 0.7), std('#2f7f5f', 0.7)],
  pages: std('#f2ead8', 0.9),
  water: new THREE.MeshPhysicalMaterial({ color: '#bfe8ff', roughness: 0.05, transmission: 0.5, transparent: true, opacity: 0.55, depthWrite: false }),
  pole: std('#3a7d3a', 0.5),
  cartBody: std('#f6f6f2', 0.3),
  cartRoof: std('#1e7f55', 0.5),
  wood: std('#8a5a2b', 0.7),
  paper: std('#fafafa', 0.9),
  gold: std('#ffcc33', 0.25, { metalness: 0.8, emissive: '#ffb000', emissiveIntensity: 0.25 }),
  ribbon: std('#c0392b', 0.5),
};

let cache: Record<string, THREE.Texture> = {};
const once = (k: string, make: () => THREE.Texture) => (cache[k] ??= make());

/** A plain bystander body: legs, torso, head, arms. Faces +z (toward the runner). */
export function makePerson(o: { top: string; legs: string; skin?: string; hair?: string; hunch?: number }): THREE.Group {
  const g = new THREE.Group();
  const top = std(o.top, 0.85);
  const legs = std(o.legs, 0.75);
  const skin = std(o.skin ?? '#c99474', 0.6);
  for (const s of [-1, 1]) {
    const l = cap(0.08, 0.72, legs);
    l.position.set(s * 0.11, 0.45, 0);
    g.add(l);
    g.add(box(0.13, 0.08, 0.26, std('#2a2a2a', 0.6), s * 0.11, 0.04, 0.05));
  }
  const upper = new THREE.Group();
  upper.position.y = 0.92;
  upper.rotation.x = o.hunch ?? 0;
  g.add(upper);
  const torso = cap(0.22, 0.42, top);
  torso.scale.set(1, 1, 0.68);
  torso.position.y = 0.38;
  upper.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 14), skin);
  head.position.y = 0.95;
  head.castShadow = true;
  upper.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.145, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), std(o.hair ?? '#2b1d14', 0.6));
  hair.position.y = 0.97;
  hair.rotation.x = -0.2;
  upper.add(hair);
  g.userData.upper = upper;
  g.userData.skin = skin;
  g.userData.top = top;
  return g;
}

function arm(mat: THREE.Material, x: number, rotX: number, rotZ = 0): THREE.Mesh {
  const a = cap(0.06, 0.42, mat);
  a.geometry.translate(0, -0.25, 0);
  a.position.set(x, 0.62, 0);
  a.rotation.set(rotX, 0, rotZ);
  return a;
}

export function makeEvangelist(): THREE.Object3D {
  const p = makePerson({ top: '#7a5233', legs: '#3b3f4a', skin: '#e0b391', hair: '#c9c4b8' });
  const up = p.userData.upper as THREE.Group;
  // Sandwich board: "COLD BREW SAVES".
  const board = once('brew', () => tex.sign(['COLD BREW', 'SAVES', 'ask me how'], '#f4ead2', '#5a3a1a', 384, 512));
  const b = box(0.62, 0.82, 0.03, [M.wood, M.wood, M.wood, M.wood, std('#fff', 0.8, { map: board }), M.wood], 0, 0.15, 0.2);
  up.add(b);
  const raised = arm(p.userData.top, 0.27, -2.6, -0.2);
  up.add(raised, arm(p.userData.top, -0.27, -1.2));
  // Raised pamphlet + iced coffee.
  const pam = box(0.2, 0.28, 0.02, std('#9fd7ff', 0.6), 0.32, 1.18, 0.12, false);
  up.add(pam);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.16, 12), std('#3b2314', 0.2, { transparent: true, opacity: 0.85 }));
  cup.position.set(-0.3, 0.3, 0.38);
  up.add(cup);
  p.userData.wave = raised;
  return p;
}

export function makeZombie(): THREE.Object3D {
  const p = makePerson({ top: '#5b6b7a', legs: '#2c3440', skin: '#c48a6a', hair: '#1a1a1a', hunch: 0.55 });
  const up = p.userData.upper as THREE.Group;
  const sleeve = std('#5b6b7a', 0.85);
  up.add(arm(sleeve, 0.22, -0.9, 0.25), arm(sleeve, -0.22, -0.9, -0.25));
  const phone = box(0.16, 0.26, 0.02, std('#111', 0.3, { emissive: '#7fd3ff', emissiveIntensity: 1.3 }), 0, 0.42, 0.48, false);
  phone.rotation.x = -0.9;
  up.add(phone);
  const hood = cap(0.16, 0.05, sleeve);
  hood.position.set(0, 0.86, -0.08);
  up.add(hood);
  return p;
}

export function makeDog(): THREE.Object3D {
  const g = new THREE.Group();
  const fur = std('#c8873f', 0.9);
  const dark = std('#5a3a1e', 0.9);
  const body = cap(0.2, 0.5, fur);
  body.rotation.x = Math.PI / 2;
  body.position.y = 0.42;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), fur);
  head.position.set(0, 0.6, 0.42);
  head.castShadow = true;
  const snout = box(0.14, 0.1, 0.16, dark, 0, 0.56, 0.58, false);
  const ears = [-1, 1].map((s) => {
    const e = box(0.06, 0.16, 0.08, dark, s * 0.12, 0.7, 0.4, false);
    e.rotation.z = s * 0.4;
    return e;
  });
  const legs = [-0.12, 0.12].flatMap((x) =>
    [-0.25, 0.25].map((z) => {
      const l = cap(0.05, 0.22, fur);
      l.position.set(x, 0.17, z);
      return l;
    }),
  );
  const tail = cap(0.035, 0.24, fur);
  tail.position.set(0, 0.56, -0.42);
  tail.rotation.x = -0.8;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 6, 16), std('#d0312d', 0.5));
  collar.position.set(0, 0.55, 0.32);
  g.add(body, head, snout, ...ears, ...legs, tail, collar);
  g.userData.tail = tail;
  g.userData.legs = legs;
  return g;
}

function makeSprinkler(): THREE.Object3D {
  const g = new THREE.Group();
  // A kids' lawn sprinkler arch: you duck under the water.
  for (const s of [-1, 1]) g.add(box(0.07, 1.0, 0.07, M.pole, s * 1.0, 0.5, -0.3));
  const arcs: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const pts = Array.from({ length: 9 }, (_, k) => {
      const x = -1 + (k / 8) * 2;
      return new THREE.Vector3(x, 1.0 + (0.95 - 0.2 * i) * (1 - x * x), -0.3 + (i - 1) * 0.14);
    });
    const a = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.05 + i * 0.01, 6), M.water);
    arcs.push(a);
    g.add(a);
  }
  g.userData.arcs = arcs;
  return g;
}

function rbox(w: number, h: number, d: number, r: number, mat: THREE.Material | THREE.Material[], x = 0, y = h / 2, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

const W = {
  tire: std('#161616', 0.85),
  rim: std('#c9ced3', 0.25, { metalness: 0.9 }),
  hub: std('#8b9298', 0.3, { metalness: 0.8 }),
  arch: std('#0d0d0d', 0.9),
  chrome: std('#dfe3e6', 0.15, { metalness: 1 }),
  head: std('#fffbe8', 0.2, { emissive: '#fff4c8', emissiveIntensity: 0.4 }),
};

/** A real-looking wheel: tyre with a rounded profile, alloy rim with spokes, hub cap, dark arch. */
export function realWheel(r: number, w: number, x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  const side = Math.sign(x) || 1;
  const tyre = new THREE.Mesh(new THREE.TorusGeometry(r * 0.78, r * 0.24, 10, 28), W.tire);
  tyre.rotation.y = Math.PI / 2;
  tyre.scale.set(1, 1, w / (r * 0.48));
  tyre.castShadow = true;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r * 0.6, w * 0.7, 24), W.rim);
  rim.rotation.z = Math.PI / 2;
  g.add(tyre, rim);
  for (let i = 0; i < 5; i++) {
    const spoke = box(0.02, r * 1.0, r * 0.12, W.hub, side * w * 0.36, 0, 0, false);
    spoke.rotation.x = (i / 5) * Math.PI;
    g.add(spoke);
  }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.16, r * 0.16, w * 0.8, 12), W.chrome);
  cap.rotation.z = Math.PI / 2;
  g.add(cap);
  const arch = new THREE.Mesh(new THREE.TorusGeometry(r * 1.08, r * 0.1, 6, 20, Math.PI), W.arch);
  arch.rotation.y = Math.PI / 2;
  arch.position.x = side * 0.02;
  g.add(arch);
  g.position.set(x, r, z);
  return g;
}

export function makeCar(len: number): THREE.Object3D {
  const g = new THREE.Group();
  g.add(rbox(1.8, 0.62, len, 0.2, M.carBody, 0, 0.66, -len / 2));
  // Cabin: rounded glass house with a body-coloured roof.
  g.add(rbox(1.62, 0.5, len * 0.52, 0.18, M.glass, 0, 1.16, -len * 0.55));
  g.add(rbox(1.6, 0.08, len * 0.46, 0.04, M.carBody, 0, 1.43, -len * 0.55));
  for (const z of [-0.85, -(len - 0.85)]) for (const x of [-0.86, 0.86]) g.add(realWheel(0.32, 0.22, x, z));
  for (const x of [-0.68, 0.68]) g.add(box(0.26, 0.12, 0.04, M.brake, x, 0.82, 0.02, false), box(0.3, 0.14, 0.04, W.head, x, 0.75, -len - 0.02, false));
  g.add(box(1.7, 0.1, 0.12, W.chrome, 0, 0.42, 0.04, false));
  for (const x of [-0.95, 0.95]) g.add(box(0.14, 0.1, 0.18, M.carBody, x, 1.05, -len * 0.3, false));
  return g;
}

function makeVan(len: number): THREE.Object3D {
  const g = new THREE.Group();
  const logo = once('van', () => tex.sign(['PARCELZ', 'we tried!'], '#f3f1ea', '#6b4a2b', 512, 256));
  // Rounded cargo body, then a lower cab with a sloped windscreen at the far end.
  g.add(rbox(2.0, 1.15, len - 1.3, 0.16, M.vanBody, 0, 0.3 + 0.575, -(len - 1.3) / 2));
  const cab = rbox(1.96, 0.95, 1.5, 0.28, M.vanBody, 0, 0.3 + 0.47, -(len - 0.75));
  g.add(cab);
  const screen = box(1.7, 0.5, 0.06, M.glass, 0, 1.0, -(len - 0.2), false);
  screen.rotation.x = -0.5;
  g.add(screen);
  for (const x of [-1.0, 1.0]) g.add(box(0.04, 0.4, 0.9, M.glass, x, 1.0, -(len - 0.8), false));
  g.add(box(2.02, 0.16, len - 1.4, M.vanStripe, 0, 0.72, -(len - 1.3) / 2, false));
  // Rear doors: split line, handles, logo.
  g.add(box(0.03, 1.0, 0.02, std('#9a9890', 0.5), 0, 0.92, 0.012, false));
  for (const x of [-0.12, 0.12]) g.add(box(0.06, 0.18, 0.04, W.chrome, x, 0.9, 0.03, false));
  const l = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.75), std('#fff', 0.5, { map: logo }));
  l.position.set(0, 1.12, 0.013);
  g.add(l);
  g.add(rbox(2.04, 0.22, 0.25, 0.06, std('#2a2a2a', 0.7), 0, 0.36, 0.05));
  for (const x of [-0.82, 0.82]) g.add(box(0.16, 0.26, 0.04, M.brake, x, 0.66, 0.02, false));
  for (const x of [-0.75, 0.75]) g.add(box(0.3, 0.16, 0.05, W.head, x, 0.72, -len - 0.02, false));
  for (const x of [-1.08, 1.08]) g.add(box(0.12, 0.18, 0.06, std('#222', 0.5), x, 1.05, -(len - 1.2), false));
  for (const z of [-1.1, -(len - 1.15)]) for (const x of [-0.98, 0.98]) g.add(realWheel(0.36, 0.26, x, z));
  // Hazard lights (double-parked!) and "sorry we missed you" notes that fly off.
  const hz = [-0.92, 0.92].map((x) => box(0.12, 0.1, 0.04, std('#f90', 0.4, { emissive: '#ffa000', emissiveIntensity: 1 }), x, 1.3, 0.02, false));
  g.add(...hz);
  g.userData.hazards = hz;
  const noteTex = once('note-small', () => tex.sign(['Sorry we', 'missed you'], '#ffe25a', '#3a3320', 256, 256));
  const notes: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const n = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), std('#fff', 0.9, { map: noteTex, side: THREE.DoubleSide }));
    n.position.set(-0.8 + (i % 3) * 0.8, 1.48, -0.5 - Math.floor(i / 3) * 2.5);
    n.rotation.x = -Math.PI / 2;
    n.userData.home = n.position.clone();
    n.userData.seed = i * 1.7;
    notes.push(n);
    g.add(n);
  }
  g.userData.notes = notes;
  return g;
}

let popupTexs: THREE.Texture[] = [];

const P = {
  busBody: std('#f2b632', 0.3, { metalness: 0.2 }),
  busStripe: std('#1e5aa8', 0.4),
  truckBox: std('#eeeeea', 0.5),
  truckCab: std('#2f6fb0', 0.3, { metalness: 0.3 }),
  plank: std('#b88a55', 0.8),
  stripe: std('#f2d03b', 0.6),
  porch: std('#e9e4da', 0.7),
  post: std('#f4f4f0', 0.6),
  roof: std('#7a6a5a', 0.85),
  hedge: std('#3f6e2c', 0.95),
  hedgeTop: std('#4f8a3a', 0.95),
  picket: std('#f7f5ef', 0.6),
  rail: std('#d8d4c8', 0.35, { metalness: 0.4 }),
  metal: std('#9aa3ab', 0.35, { metalness: 0.7 }),
  velvet: std('#2f6b6b', 1),
  velvetDark: std('#245757', 1),
  pillow: std('#d9a441', 0.95),
  wood: std('#6b4428', 0.5),
};

function wheel(r: number, w: number, x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 20), M.tire);
  t.rotation.z = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.02, 16), P.metal);
  hub.rotation.z = Math.PI / 2;
  g.add(t, hub);
  g.position.set(x, r, z);
  t.castShadow = true;
  return g;
}

/** Platforms, ramps and rails. */
function makeSurface(kind: KindId, len: number): THREE.Object3D | null {
  const g = new THREE.Group();
  switch (kind) {
    case 'bus': {
      const t = once('bus', () => tex.sign(['ROUTE 12', 'Not in service · ever'], '#f2b632', '#1a2230', 512, 160));
      g.add(rbox(2.1, 2.4, len, 0.22, P.busBody, 0, 0.5 + 1.2, -len / 2));
      g.add(box(2.12, 0.18, len, P.busStripe, 0, 1.3, -len / 2, false));
      for (let z = 1.2; z < len - 1; z += 1.6) for (const x of [-1.06, 1.06]) g.add(box(0.02, 0.8, 1.3, M.glass, x, 2.1, -z, false));
      g.add(box(1.8, 0.9, 0.02, M.glass, 0, 2.0, 0.01, false));
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.5), std('#fff', 0.6, { map: t }));
      sign.position.set(0, 2.65, 0.02);
      g.add(sign);
      for (const z of [-1.8, -(len - 1.8)]) for (const x of [-1.0, 1.0]) g.add(realWheel(0.5, 0.3, x, z));
      return g;
    }
    case 'truck': {
      const t = once('truck', () => tex.sign(['MOVING DAY', 'we lift · you sweat'], '#eeeeea', '#2f6fb0', 512, 256));
      g.add(box(2.1, 2.3, len - 1.8, [P.truckBox, P.truckBox, P.truckBox, P.truckBox, std('#fff', 0.6, { map: t }), P.truckBox], 0, 0.6 + 1.15, -(len - 1.8) / 2));
      g.add(rbox(2.0, 1.7, 1.8, 0.25, P.truckCab, 0, 0.5 + 0.85, -(len - 0.9)));
      for (const z of [-1.0, -(len - 2.5), -(len - 0.6)]) for (const x of [-0.98, 0.98]) g.add(realWheel(0.45, 0.28, x, z));
      return g;
    }
    case 'ramp':
    case 'rampHi':
    case 'pillow': {
      const top = kind === 'ramp' ? 1.45 : kind === 'pillow' ? 1.45 : 2.9;
      const angle = Math.atan2(top, len);
      const slope = Math.hypot(top, len);
      const mat = kind === 'pillow' ? P.pillow : P.plank;
      const deck = box(1.9, 0.12, slope, mat, 0, top / 2, -len / 2);
      deck.rotation.x = angle;
      g.add(deck);
      if (kind === 'pillow') {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), mat);
        puff.scale.set(1.0, top * 0.55, len * 0.5);
        puff.position.set(0, top * 0.4, -len * 0.55);
        puff.castShadow = true;
        g.add(puff);
      } else {
        // Warning stripes and a trestle under the high end.
        for (let i = 0; i < 4; i++) {
          const st = box(1.92, 0.13, 0.25, P.stripe, 0, 0, 0, false);
          const f = (i + 0.5) / 4;
          st.position.set(0, top * f + 0.01, -len * f);
          st.rotation.x = angle;
          g.add(st);
        }
        g.add(box(1.7, top, 0.15, P.plank, 0, top / 2, -len + 0.1));
      }
      return g;
    }
    case 'stairs': {
      const steps = 8;
      for (let i = 0; i < steps; i++) {
        const h = (2.9 * (i + 1)) / steps;
        g.add(box(1.9, h, len / steps, P.porch, 0, h / 2, -(i + 0.5) * (len / steps)));
      }
      for (const x of [-0.95, 0.95]) {
        const rail = box(0.06, 0.06, Math.hypot(len, 2.9), P.post, x, 2.9 / 2 + 0.9, -len / 2, false);
        rail.rotation.x = Math.atan2(2.9, len);
        g.add(rail);
      }
      return g;
    }
    case 'carport':
    case 'shelf': {
      const indoor = kind === 'shelf';
      g.add(box(2.1, 0.18, len, indoor ? P.wood : P.roof, 0, 2.9 - 0.09, -len / 2));
      for (const z of [-0.2, -(len - 0.2)]) for (const x of [-0.98, 0.98]) g.add(box(0.12, 2.8, 0.12, indoor ? P.wood : P.post, x, 1.4, z));
      if (!indoor) g.add(box(2.2, 0.22, 0.1, P.post, 0, 2.75, 0.02, false));
      return g;
    }
    case 'hedgeTop': {
      const h = box(1.9, 1.15, len, P.hedge, 0, 0.575, -len / 2);
      const top = box(1.95, 0.12, len, P.hedgeTop, 0, 1.19, -len / 2);
      g.add(h, top);
      return g;
    }
    case 'fence': {
      for (let z = 0.15; z < len; z += 0.35) g.add(box(0.1, 0.92, 0.09, P.picket, 0, 0.46, -z, false));
      g.add(box(0.12, 0.08, len, P.rail, 0, 0.98, -len / 2));
      g.add(box(0.08, 0.06, len, P.picket, 0, 0.35, -len / 2, false));
      return g;
    }
    case 'tightrope': {
      const pts = Array.from({ length: 9 }, (_, i) => new THREE.Vector3(0, 1.45 - Math.sin((Math.PI * i) / 8) * 0.06, -(i / 8) * len));
      const c = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.09, 8), M.cable);
      c.castShadow = true;
      g.add(c);
      return g;
    }
    case 'ac': {
      g.add(box(1.4, 0.7, len, std('#c9ccd0', 0.4, { metalness: 0.5 }), 0, 0.35, -len / 2));
      const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 16), std('#333', 0.5));
      fan.position.set(0, 0.72, -len / 2);
      g.add(fan);
      return g;
    }
    case 'footstool': {
      g.add(box(2.0, 2.3, len, P.velvet, 0, 0.6 + 1.15, -len / 2));
      g.add(box(2.05, 0.15, len + 0.05, P.velvetDark, 0, 2.85, -len / 2));
      for (const z of [-0.4, -(len - 0.4)]) for (const x of [-0.8, 0.8]) g.add(box(0.25, 0.6, 0.25, P.wood, x, 0.3, z));
      return g;
    }
    case 'armrest': {
      g.add(box(2.1, 2.9, len, P.velvet, 0, 1.45, -len / 2));
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, len, 24), P.velvetDark);
      roll.rotation.x = Math.PI / 2;
      roll.scale.set(1, 1, 0.25);
      roll.position.set(0, 2.85, -len / 2);
      g.add(roll);
      return g;
    }
  }
  return null;
}

/** Downtown, Kitchen and boss-projectile meshes. Same conventions as makeObstacle. */
function makeExtra(kind: KindId, len: number): THREE.Object3D | null {
  const g = new THREE.Group();
  const glow = (t: THREE.Texture) => std('#fff', 0.4, { map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.8 });
  const edge = std('#ddd');
  const panel = (w: number, h: number, t: THREE.Texture, y: number, d = 0.1) => box(w, h, d, [edge, edge, edge, edge, glow(t), edge], 0, y, -0.15);
  switch (kind) {
    case 'billboard': {
      const t = once('billboard', () => tex.sign(['50% OFF*', '*of nothing', 'TODAY ONLY · EVERY DAY'], '#ffd23f', '#c0262d', 512, 320, true));
      const p = panel(2.0, 1.3, t, 1.15 + 0.65 + 0.05);
      p.userData.flutter = true;
      g.add(p);
      g.add(box(0.08, 1.2, 0.08, std('#333', 0.4, { metalness: 0.6 }), 0, 2.4 + 0.6, -0.15, false));
      return g;
    }
    case 'march': {
      const p = makePerson({ top: ['#3db6e8', '#e8664f', '#7dd36b'][(Math.random() * 3) | 0], legs: '#333' });
      p.position.z = -0.4;
      const sign = once('wifi', () => tex.sign(['FREE', 'WI-FI', 'NOW'], '#ffffff', '#1e5aa8', 256, 256));
      const board = box(0.7, 0.6, 0.03, [edge, edge, edge, edge, std('#fff', 0.7, { map: sign }), edge], 0, 2.35, 0.1);
      const stick = box(0.04, 0.9, 0.04, std('#8a5a2b', 0.8), 0, 1.75, 0.1, false);
      p.add(board, stick);
      g.add(p);
      g.userData.person = p;
      return g;
    }
    case 'hydrant': {
      const red = std('#c62828', 0.4);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.65, 16), red);
      body.position.set(0, 0.33, -0.3);
      body.castShadow = true;
      const capTop = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), red);
      capTop.position.set(0, 0.65, -0.3);
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.6, 10), red);
      nozzle.rotation.z = Math.PI / 2;
      nozzle.position.set(0, 0.45, -0.3);
      g.add(body, capTop, nozzle);
      return g;
    }
    case 'scaffold': {
      const pipe = std('#9aa3ab', 0.35, { metalness: 0.8 });
      g.add(box(2.1, 0.12, len, std('#b88a55', 0.8), 0, 2.84, -len / 2));
      for (let z = 0.2; z <= len - 0.1; z += 2.4) for (const x of [-1.0, 1.0]) g.add(box(0.08, 2.9, 0.08, pipe, x, 1.45, -z));
      for (const x of [-1.0, 1.0]) g.add(box(0.06, 0.06, len, pipe, x, 1.4, -len / 2, false), box(0.06, 0.06, len, pipe, x, 3.6, -len / 2, false));
      const net = once('net', () => tex.sign(['WE’RE BUILDING', 'SOMETHING (?)'], '#2f7d46', '#e9f2e9', 512, 160));
      const n = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.9), std('#fff', 0.8, { map: net, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
      n.rotation.y = Math.PI / 2;
      n.position.set(1.02, 3.2, -len / 2);
      g.add(n);
      return g;
    }
    case 'newsstand': {
      const t = once('news', () => tex.sign(['NEWS', 'it’s all bad'], '#1e5aa8', '#ffffff', 256, 160));
      g.add(rbox(1.9, 1.45, len, 0.08, std('#2e6fb5', 0.5), 0, 0.725, -len / 2));
      g.add(box(1.9, 0.5, 0.04, [edge, edge, edge, edge, std('#fff', 0.6, { map: t }), edge], 0, 1.0, 0.02, false));
      return g;
    }
    case 'pricetag':
    case 'pricetagHi': {
      const hi = kind === 'pricetagHi';
      const h = hi ? 2.9 : 1.45;
      const t = once(kind, () => tex.sign([hi ? '$7.99' : '$4.99', hi ? 'was $2.99' : 'was $3.99'], '#fff6c8', '#c0262d', 384, 256));
      g.add(box(1.9, 0.1, len, std('#fff6c8', 0.7), 0, h - 0.05, -len / 2));
      g.add(box(1.9, 0.9, 0.05, [edge, edge, edge, edge, std('#fff', 0.7, { map: t }), edge], 0, h - 0.5, 0.01));
      g.add(box(0.12, h, 0.12, std('#d8d4c8', 0.4, { metalness: 0.5 }), 0, h / 2, -len / 2));
      return g;
    }
    case 'cereal': {
      const t = once('cereal', () => tex.sign(['CRUNCH-O’S', 'NEW! 30% AIR', 'same great box'], '#f2b632', '#7a2e24', 384, 512));
      g.add(box(1.9, 3.4, len, [std('#f2b632', 0.7), std('#f2b632', 0.7), std('#e9e4da', 0.8), std('#e9e4da', 0.8), std('#fff', 0.7, { map: t }), std('#f2b632', 0.7)], 0, 1.7, -len / 2));
      return g;
    }
    case 'spoon': {
      const steel = std('#d9dde0', 0.15, { metalness: 1 });
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.7, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), steel);
      bowl.scale.set(1.1, 0.5, 0.75);
      bowl.rotation.x = Math.PI;
      bowl.position.set(0, 0.36, -0.8);
      const handle = box(0.22, 0.08, 2.4, steel, 0.9, 0.12, -0.8, false);
      handle.rotation.y = 1.3;
      g.add(bowl, handle);
      return g;
    }
    case 'checkout': {
      const t = once('checkout', () => tex.sign(['UNEXPECTED ITEM', 'IN RUNNING AREA'], '#103a2a', '#7dffa0', 512, 256));
      g.add(rbox(1.8, 1.3, len, 0.1, std('#e9e4da', 0.6), 0, 0.65, -len / 2));
      const scr = box(1.2, 0.8, 0.08, [edge, edge, edge, edge, glow(t), edge], 0, 1.75, -len / 2);
      scr.rotation.x = -0.25;
      g.add(scr, box(0.1, 0.5, 0.1, edge, 0, 1.4, -len / 2, false));
      return g;
    }
    case 'toaster': {
      const chrome = std('#dfe3e6', 0.12, { metalness: 1 });
      g.add(rbox(2.0, 2.9, len, 0.35, chrome, 0, 1.45, -len / 2));
      for (const z of [-len * 0.3, -len * 0.7]) g.add(box(1.2, 0.05, 0.35, std('#222', 0.6), 0, 2.91, z, false));
      g.add(box(0.15, 0.4, 0.3, std('#222', 0.5), 1.05, 2.1, -len / 2, false));
      return g;
    }
    case 'coupon': {
      const t = once('coupon', () => tex.sign(['CLIP ME!', '5¢ OFF', 'expires yesterday'], '#ffffff', '#1e7f55', 512, 320, true));
      const p = panel(1.95, 1.3, t, 1.84, 0.04);
      p.userData.bob = 1.84;
      g.add(p);
      return g;
    }
    case 'cart': {
      // Wire shopping cart: basket, handle, four castors. Rolls at you.
      const wire = std('#c9ced3', 0.3, { metalness: 0.9 });
      const red = std('#c0392b', 0.5);
      const basket = new THREE.Group();
      basket.position.set(0, 0.55, -0.65);
      basket.add(box(1.1, 0.04, 1.2, wire, 0, 0, 0), box(1.1, 0.5, 0.04, wire, 0, 0.25, 0.6), box(1.1, 0.5, 0.04, wire, 0, 0.25, -0.6));
      for (const x of [-0.55, 0.55]) basket.add(box(0.04, 0.5, 1.2, wire, x, 0.25, 0));
      for (let z = -0.45; z <= 0.45; z += 0.3) basket.add(box(1.1, 0.02, 0.02, wire, 0, 0.42, z, false));
      g.add(basket, box(1.2, 0.08, 0.08, red, 0, 1.0, 0.0));
      for (const x of [-0.45, 0.45]) for (const z of [-0.2, -1.1]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 10), M.tire);
        w.rotation.z = Math.PI / 2;
        w.position.set(x, 0.1, z);
        g.add(w);
      }
      return g;
    }
    case 'rollbin': {
      const r = new THREE.Group();
      r.position.set(0, 0.45, -0.45);
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 1.6, 18), M.binBlue);
      can.rotation.z = Math.PI / 2;
      can.castShadow = true;
      r.add(can, box(0.06, 0.86, 0.86, M.binLid, 0.82, 0, 0, false));
      r.userData.roller = 0.45;
      g.add(r);
      g.userData.roll = r;
      return g;
    }
    case 'orange': {
      const r = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 14), std('#f39c12', 0.6));
      r.position.set(0, 0.42, -0.45);
      r.castShadow = true;
      r.add(box(0.06, 0.12, 0.06, std('#3a7d3a', 0.6), 0, 0.42, 0, false));
      r.userData.roller = 0.42;
      g.add(r);
      g.userData.roll = r;
      return g;
    }
    case 'drone': {
      const d = new THREE.Group();
      d.position.set(0, 1.8, -0.4);
      d.add(box(0.7, 0.18, 0.7, std('#2b2f36', 0.4), 0, 0, 0));
      const rotors: THREE.Mesh[] = [];
      for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) {
        d.add(box(0.05, 0.05, 0.05, std('#111'), x, 0.1, z, false));
        const r = box(0.6, 0.01, 0.06, std('#999', 0.4), x, 0.14, z, false);
        rotors.push(r);
        d.add(r);
      }
      d.add(box(0.5, 0.4, 0.5, M.cardboard, 0, -0.32, 0));
      d.add(box(0.12, 0.08, 0.04, std('#f33', 0.3, { emissive: '#ff2020', emissiveIntensity: 2 }), 0, 0, 0.36, false));
      d.userData.rotors = rotors;
      g.add(d);
      g.userData.drone = d;
      return g;
    }
    case 'toycar':
    case 'rccar': {
      const toy = kind === 'toycar';
      const body = std(toy ? '#e74c3c' : '#2ecc71', 0.3, { metalness: 0.3 });
      g.add(rbox(1.3, 0.38, len, 0.15, body, 0, 0.3, -len / 2));
      g.add(rbox(0.9, 0.22, len * 0.45, 0.1, toy ? std('#f5d76e', 0.4) : M.glass, 0, 0.58, -len * 0.55));
      for (const z of [-0.3, -(len - 0.3)]) for (const x of [-0.6, 0.6]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.12, 12), M.tire);
        w.rotation.z = Math.PI / 2;
        w.position.set(x, 0.15, z);
        g.add(w);
      }
      if (toy) {
        const key = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 6, 12), std('#c9a24a', 0.3, { metalness: 0.9 }));
        key.position.set(0, 0.62, -0.1);
        g.add(key);
        g.userData.key = key;
      } else g.add(box(0.03, 0.6, 0.03, std('#111'), 0.4, 0.8, -len + 0.2, false));
      return g;
    }
    case 'gantry': {
      // An overhead sign on a gantry: it only matters if you're up on the roofs.
      const t = once('gantry', () => tex.sign(['LOW CLEARANCE', 'yes, you up there'], '#1e7f55', '#ffffff', 512, 160));
      const steel = std('#7d858c', 0.4, { metalness: 0.7 });
      g.add(box(2.1, 0.9, 0.12, [steel, steel, steel, steel, std('#fff', 0.6, { map: t }), steel], 0, 1.2 + 0.45, -0.3));
      g.add(box(2.4, 0.12, 0.12, steel, 0, 2.15, -0.3, false));
      return g;
    }
    case 'trampoline': {
      const frame = std('#2b2f36', 0.5, { metalness: 0.4 });
      const mat = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.06, 28), std('#1a1a1a', 0.8));
      mat.position.set(0, 0.34, -len / 2);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.08, 8, 28), std('#2f6fb0', 0.5));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 0.36, -len / 2);
      g.add(mat, ring);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        g.add(box(0.07, 0.36, 0.07, frame, Math.cos(a) * 1.0, 0.18, -len / 2 + Math.sin(a) * 1.0, false));
      }
      return g;
    }
    case 'traincar':
    case 'engine': {
      const eng = kind === 'engine';
      const body = std(eng ? '#c0392b' : ['#2f6fb0', '#f2b632', '#27ae60'][(Math.random() * 3) | 0], 0.35, { metalness: 0.2 });
      const h = eng ? 1.9 : 1.45;
      g.add(rbox(1.7, h - 0.35, len - 0.3, 0.15, body, 0, 0.35 + (h - 0.35) / 2, -len / 2));
      if (eng) {
        const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, len * 0.55, 18), std('#222', 0.4, { metalness: 0.5 }));
        boiler.rotation.x = Math.PI / 2;
        boiler.position.set(0, 1.2, -len * 0.7);
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.6, 12), std('#222', 0.4));
        stack.position.set(0, 2.1, -len + 0.6);
        g.add(boiler, stack);
      }
      for (let z = 0.6; z < len - 0.2; z += 1.4) for (const x of [-0.75, 0.75]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 14), std('#c9a24a', 0.3, { metalness: 0.8 }));
        w.rotation.z = Math.PI / 2;
        w.position.set(x, 0.28, -z);
        g.add(w);
      }
      g.add(box(0.3, 0.1, 0.3, std('#333'), 0, 0.3, 0.12, false));
      return g;
    }
    case 'grabber': {
      const a = makeGrabber();
      a.position.z = -0.35;
      g.add(a);
      g.userData.alien = a;
      return g;
    }
    case 'grabstack': {
      const a = makeGrabStack();
      a.position.z = -0.4;
      g.add(a);
      g.userData.alien = a;
      return g;
    }
    case 'beam':
      return makeBeam(len);
    case 'abductee':
      return makeAbductee();
    case 'scout': {
      const a = makeScout(len);
      g.add(a);
      g.userData.alien = a;
      return g;
    }
    case 'jumbotruck': {
      // A flatbed with the Jumbotron standing up on it; the world puts the boss's screen on it.
      g.add(box(2.1, 0.5, len - 2.2, std('#3a3f45', 0.5, { metalness: 0.4 }), 0, 2.65, -(len - 2.2) / 2));
      g.add(box(2.0, 2.4, len - 2.2, std('#5a6068', 0.5, { metalness: 0.3 }), 0, 1.2, -(len - 2.2) / 2));
      g.add(rbox(2.0, 2.4, 2.2, 0.25, std('#c0392b', 0.3, { metalness: 0.3 }), 0, 1.7, -(len - 1.1)));
      const frame = std('#2b2f33', 0.4, { metalness: 0.7 });
      g.add(box(2.3, 2.6, 0.3, frame, 0, 4.3, -(len - 3)));
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.3), std('#111', 0.3));
      scr.position.set(0, 4.3, -(len - 3) + 0.16);
      scr.name = 'jumboScreen';
      g.add(scr);
      const plug = box(0.4, 0.3, 0.5, std('#f2b632', 0.4, { emissive: '#ffb000', emissiveIntensity: 0.8 }), 0, 3.1, -(len - 3.6));
      g.add(plug);
      for (const z of [-1.2, -(len - 4), -(len - 1)]) for (const x of [-0.98, 0.98]) g.add(realWheel(0.48, 0.3, x, z));
      return g;
    }
    case 'envpile': {
      const paper = std('#f3ead6', 0.8);
      const red = std('#c0262d', 0.6);
      for (let i = 0; i < 7; i++) {
        const e = box(1.6 - (i % 3) * 0.2, 0.12, 1.1, i % 3 ? paper : red, ((i * 37) % 10) / 30 - 0.15, 0.08 + i * 0.13, -0.7, i === 0);
        e.rotation.y = (i - 3) * 0.2;
        g.add(e);
      }
      const t = once('pastdue2', () => tex.sign(['PAST DUE'], '#f3ead6', '#c0262d', 256, 80));
      const sticker = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.3), std('#fff', 0.7, { map: t }));
      sticker.position.set(0, 0.6, 0.0);
      g.add(sticker);
      return g;
    }
    case 'icewall':
    case 'latefee': {
      const ice = kind === 'icewall';
      const t = ice ? null : once('latefee', () => tex.sign(['LATE FEE', '$35.00', 'non-negotiable'], '#f3ead6', '#c0262d', 384, 512));
      const mat = ice
        ? new THREE.MeshPhysicalMaterial({ color: '#bfe8ff', roughness: 0.05, transmission: 0.6, transparent: true, opacity: 0.8 })
        : std('#fff', 0.7, { map: t! });
      g.add(box(1.8, 2.5, 0.4, mat, 0, 1.3, -0.2));
      return g;
    }
    case 'icecube':
    case 'envelope': {
      const ice = kind === 'icecube';
      const mat = ice
        ? new THREE.MeshPhysicalMaterial({ color: '#d8f3ff', roughness: 0.05, transmission: 0.7, transparent: true, opacity: 0.85 })
        : std('#f3ead6', 0.8);
      if (ice) for (const x of [-0.55, 0.55]) g.add(rbox(0.7, 0.6, 0.6, 0.1, mat, x, 0.3, -0.3));
      else g.add(box(1.9, 0.5, 0.4, mat, 0, 0.25, -0.2), box(1.9, 0.08, 0.42, std('#c0262d', 0.6), 0, 0.42, -0.2, false));
      return g;
    }
    case 'frost':
    case 'invoice': {
      const ice = kind === 'frost';
      const t = once(kind, () => tex.sign([ice ? '❄ FROST ❄' : 'INVOICE #4417'], ice ? '#cfefff' : '#fffdf5', ice ? '#2f6fb0' : '#1a2230', 512, 96));
      const p = box(2.0, 0.5, 0.06, [edge, edge, edge, edge, glow(t), edge], 0, 1.35, -0.15);
      p.userData.bob = 1.35;
      g.add(p);
      return g;
    }
  }
  return null;
}

/** The pet door at the end of a room: run through and you're full size again. */
export function makePetDoor(): THREE.Group {
  const g = new THREE.Group();
  const wall = std('#d9cdb0', 0.9);
  g.add(box(100, 75, 1, wall, 0, 37.5, -0.5, false));
  // A 7 m wide flap opening (a real 23 cm pet door at 1/30 scale), frame, and the flap itself.
  const frame = std('#f4efe6', 0.5);
  g.add(box(8.4, 0.6, 1.4, frame, 0, 7.3, -0.5, false), box(0.6, 7.6, 1.4, frame, -4.2, 3.8, -0.5, false), box(0.6, 7.6, 1.4, frame, 4.2, 3.8, -0.5, false));
  const flap = new THREE.Mesh(
    new THREE.PlaneGeometry(7.8, 7),
    new THREE.MeshPhysicalMaterial({ color: '#c9b78f', roughness: 0.3, transmission: 0.3, transparent: true, opacity: 0.75, side: THREE.DoubleSide }),
  );
  flap.geometry.translate(0, -3.5, 0);
  flap.position.set(0, 7.0, -0.4);
  g.add(flap);
  g.userData.flap = flap;
  // Daylight on the other side.
  const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 7), new THREE.MeshBasicMaterial({ color: '#fff6dc' }));
  glowPlane.position.set(0, 3.5, -1.3);
  g.add(glowPlane);
  return g;
}

/** Boss bodies for the screen bosses other than the Smart TV. */
export function makeScreenBossBody(kind: 'jumbotron' | 'fridge' | 'bills', screen: TvScreen): THREE.Group {
  const g = new THREE.Group();
  const scr = (w: number, h: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std('#fff', 0.2, { map: screen.texture, emissive: '#ffffff', emissiveMap: screen.texture, emissiveIntensity: 1 }));
    m.position.set(0, y, z);
    return m;
  };
  if (kind === 'jumbotron') {
    // A building-sized screen on a steel frame, straddling the street.
    const steel = std('#3a3f45', 0.4, { metalness: 0.7 });
    g.add(box(22, 12.5, 0.8, std('#111', 0.4), 0, 14, 0), scr(21, 11.8, 14, 0.42));
    for (const x of [-10, 10]) g.add(box(0.8, 9, 0.8, steel, x, 4.5, 0));
  } else if (kind === 'fridge') {
    const white = new THREE.MeshPhysicalMaterial({ color: '#f4f6f7', roughness: 0.2, clearcoat: 1 });
    g.add(rbox(20, 52, 18, 1.2, white, 0, 26, -9));
    g.add(box(0.6, 18, 1, std('#c9ced3', 0.2, { metalness: 0.9 }), 8, 30, 0.2), box(0.6, 10, 1, std('#c9ced3', 0.2, { metalness: 0.9 }), 8, 12, 0.2));
    g.add(box(19.6, 0.4, 0.5, std('#d0d4d8', 0.5), 0, 21, 0.1, false));
    g.add(scr(8, 4.5, 34, 0.25));
  } else {
    // The Bills: a big blue mailbox, flag up, mouth stuffed with envelopes, a screen for a face.
    const blue = std('#2b4a8a', 0.4, { metalness: 0.3 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 14, 32, 1, false, 0, Math.PI), blue);
    body.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    body.position.set(0, 10, -7);
    g.add(body, box(12, 10, 14, blue, 0, 5, -7));
    g.add(box(1.6, 10, 1.6, std('#333', 0.5), 0, -0.0 + 0, -7, false));
    g.add(box(0.4, 6, 0.4, std('#c0262d', 0.5), 6.4, 12, -8), box(2.6, 1.6, 0.3, std('#c0262d', 0.5), 7.6, 14.5, -8));
    for (let i = 0; i < 8; i++) {
      const e = box(2.4, 0.08, 1.6, std('#f3ead6', 0.8), -3 + i * 0.9, 6 + (i % 3) * 0.4, 0.4, false);
      e.rotation.z = (i - 4) * 0.12;
      g.add(e);
    }
    g.add(scr(9, 5, 11, 0.25));
  }
  return g;
}

/** Kenney models for set pieces, fitted to the gameplay box. Null = use the hand-built mesh. */
let seedN = 0;
function modelFor(kind: KindId, len: number): THREE.Object3D | null {
  const n = seedN++;
  // Kenney vehicles face +z; ours drive toward −z with the rear at z = 0.
  const v = (key: string, w: number, h: number) => model(`cars/${key}`, { w, h, len, stretch: true, rotateY: Math.PI });
  switch (kind) {
    case 'car':
      return v(pick(['sedan', 'hatchback-sports', 'suv', 'taxi', 'police', 'sedan'], n * 7), 1.9, 1.2);
    case 'van': {
      const g = v('delivery', 2.05, 1.55);
      if (g) addVanExtras(g, len);
      return g;
    }
    case 'truck':
      return v(pick(['truck', 'garbage-truck'], n), 2.1, 2.95);
    case 'boxes': {
      if (!hasModel('furniture/cardboardBoxClosed')) return null;
      const g = new THREE.Group();
      for (const [x, y, s] of [[-0.42, 0, 0.75], [0.42, 0, 0.7], [0, 0.42, 0.5]] as const) {
        const b = model('furniture/cardboardBoxClosed', { w: s, h: s * 0.66, anchor: 'center' })!;
        b.position.set(x, y, -0.55);
        b.rotation.y = (x + y) * 2;
        g.add(b);
      }
      g.add(box(0.28, 0.28, 0.01, M.sticky, -0.4, 0.3, -0.14, false));
      return g;
    }
    case 'bins': {
      if (!hasModel('furniture/trashcan')) return null;
      const g = new THREE.Group();
      for (const x of [-0.45, 0.45]) {
        const b = model('furniture/trashcan', { w: 0.75, h: 0.95, stretch: true, anchor: 'center' })!;
        b.position.set(x, 0, -0.45);
        g.add(b);
      }
      return g;
    }
    case 'mug': {
      const m = model('food/mug', { h: 3.2, anchor: 'center' });
      if (m) m.position.z = -len / 2;
      if (!m) return null;
      const g = new THREE.Group();
      g.add(m);
      return g;
    }
    case 'orange': {
      const m = model('food/orange', { h: 0.85, anchor: 'center' });
      if (!m) return null;
      const g = new THREE.Group();
      const r = new THREE.Group();
      r.position.set(0, 0.42, -0.45);
      m.position.y = -0.42;
      r.add(m);
      r.userData.roller = 0.42;
      g.add(r);
      g.userData.roll = r;
      return g;
    }
    case 'toaster':
      return model('furniture/toaster', { w: 2.0, h: 2.95, len, stretch: true, rotateY: Math.PI });
    case 'bookstack':
    case 'book': {
      if (!hasModel('furniture/books')) return null;
      return null;
    }
  }
  return null;
}

/** The van's "sorry we missed you" notes and hazard lights, on top of a model. */
function addVanExtras(g: THREE.Group, len: number) {
  const hz = [-0.92, 0.92].map((x) => box(0.12, 0.1, 0.04, std('#f90', 0.4, { emissive: '#ffa000', emissiveIntensity: 1 }), x, 1.3, 0.04, false));
  g.add(...hz);
  g.userData.hazards = hz;
  const noteTex = once('note-small', () => tex.sign(['Sorry we', 'missed you'], '#ffe25a', '#3a3320', 256, 256));
  const notes: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const n = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), std('#fff', 0.9, { map: noteTex, side: THREE.DoubleSide }));
    n.position.set(-0.8 + (i % 3) * 0.8, 1.58, -0.5 - Math.floor(i / 3) * (len / 3));
    n.rotation.x = -Math.PI / 2;
    n.userData.home = n.position.clone();
    n.userData.seed = i * 1.7;
    notes.push(n);
    g.add(n);
  }
  g.userData.notes = notes;
}

export function makeObstacle(kind: KindId, len: number): THREE.Object3D {
  const fromModel = modelFor(kind, len);
  if (fromModel) return fromModel;
  const surf = makeSurface(kind, len) ?? makeExtra(kind, len);
  if (surf) return surf;
  const g = new THREE.Group();
  switch (kind) {
    case 'van':
      g.add(makeVan(len));
      break;
    case 'car':
      g.add(makeCar(len));
      break;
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
      g.add(box(0.28, 0.28, 0.01, M.sticky, -0.4, 0.3, -0.14, false));
      break;
    }
    case 'brochure': {
      const t = once('brochure', () => tex.sign(['GUTTERS!', 'SOLAR! KNIVES!'], '#e9f2ff', '#1d4f91', 256, 256));
      const b = box(1.5, 0.5, 0.6, [M.paper, M.paper, std('#fff', 0.8, { map: t }), M.paper, std('#fff', 0.8, { map: t }), M.paper], 0, 0.25, -0.35);
      b.rotation.y = 0.12;
      g.add(b);
      break;
    }
    case 'bins':
      for (const [x, mat] of [[-0.45, M.binBlue], [0.45, M.binGreen]] as const) {
        g.add(box(0.7, 0.85, 0.75, mat, x, 0.425, -0.45), box(0.76, 0.1, 0.82, M.binLid, x, 0.9, -0.45));
      }
      break;
    case 'note': {
      const t = once('note', () => tex.sign(['Sorry we', 'missed you!', 'we left it… somewhere'], '#ffe25a', '#3a3320', 512, 512));
      const n = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.6), std('#fff', 0.9, { map: t, side: THREE.DoubleSide }));
      n.position.y = 1.15 + 0.85;
      n.castShadow = true;
      n.userData.flutter = true;
      g.add(n);
      break;
    }
    case 'salesman': {
      const s = makeSalesman();
      s.position.z = -0.4;
      g.add(s);
      break;
    }
    case 'evangelist': {
      const e = makeEvangelist();
      e.position.z = -0.4;
      g.add(e);
      g.userData.person = e;
      break;
    }
    case 'zombie': {
      const z = makeZombie();
      z.position.z = -0.35;
      g.add(z);
      g.userData.person = z;
      break;
    }
    case 'dog': {
      const d = makeDog();
      d.position.z = -0.45;
      g.add(d);
      g.userData.dog = d;
      break;
    }
    case 'sprinkler':
      g.add(makeSprinkler());
      break;
    case 'cable': {
      const pts = [-1.1, -0.5, 0, 0.5, 1.1].map((x, i) => new THREE.Vector3(x, 0.28 + (i % 2 ? 0.04 : -0.02), -0.25 + (i % 2 ? 0.08 : -0.05)));
      const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.17, 10), M.cable);
      t.castShadow = true;
      g.add(t);
      break;
    }
    case 'popup':
    case 'subtitle':
    case 'loadbar':
    case 'trailer': {
      if (!popupTexs.length) {
        popupTexs = [
          tex.sign(['YOU WON!!', 'a free phone*', '*not really'], '#ff3d7f', '#fff', 512, 384, true),
          tex.sign(['HOT SINGLE', 'SOCKS NEAR YOU', 'click here'], '#4a2cff', '#ffe25a', 512, 384, true),
          tex.sign(['ALLOW', 'COOKIES?', 'all of them'], '#11a36b', '#fff', 512, 384, true),
          tex.sign(['DOCTORS HATE', 'THIS RUG', 'one weird trick'], '#ff8a00', '#1a1a1a', 512, 384, true),
        ];
      }
      const glow = (t: THREE.Texture) => std('#fff', 0.4, { map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.8 });
      const edge = std('#ddd');
      if (kind === 'popup') {
        const t = popupTexs[(Math.random() * popupTexs.length) | 0];
        const p = box(1.95, 1.4, 0.08, [edge, edge, edge, edge, glow(t), edge], 0, 1.84, -0.15);
        p.userData.bob = 1.84;
        g.add(p);
      } else if (kind === 'subtitle') {
        const t = once('sub', () => tex.sign(['[DRAMATIC MUSIC]'], '#000000', '#ffffff', 512, 96));
        const p = box(2.0, 0.5, 0.06, [edge, edge, edge, edge, glow(t), edge], 0, 1.35, -0.15);
        p.userData.bob = 1.35;
        g.add(p);
      } else if (kind === 'loadbar') {
        const t = once('load', () => tex.sign(['BUFFERING 99%'], '#1a3a8a', '#9fd3ff', 512, 96));
        g.add(box(2.0, 0.5, 0.1, [edge, edge, edge, edge, glow(t), edge], 0, 0.27, -0.2));
      } else {
        const t = once('trailer', () => tex.sign(['IN A WORLD…', 'COMING SOON', 'to every screen'], '#120a1e', '#ffd23f', 384, 512));
        const p = box(1.8, 2.5, 0.12, [edge, edge, edge, edge, glow(t), edge], 0, 1.3, -0.2);
        g.add(p);
      }
      break;
    }
    case 'remote': {
      g.add(box(1.5, 0.65, len, M.remote, 0, 0.325, -len / 2));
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
      g.add(m, c, h);
      break;
    }
    case 'book':
    case 'bookstack': {
      const n = kind === 'book' ? 1 : 2;
      for (let i = 0; i < n; i++) {
        const cover = M.books[(i * 3 + ((Math.random() * 4) | 0)) % 4];
        const y0 = i * 0.72;
        const w = 1.9 - i * 0.15;
        g.add(box(w, 0.08, len, cover, i * 0.05, y0 + 0.66, -len / 2), box(w - 0.05, 0.56, len - 0.06, M.pages, i * 0.05, y0 + 0.34, -len / 2), box(w, 0.08, len, cover, i * 0.05, y0 + 0.04, -len / 2));
      }
      break;
    }
  }
  return g;
}

// ---------- power-ups ----------

/** A floating pickup for a power-up (spins, with a halo). */
export function makePowerPickup(kind: import('./content').PowerKind): THREE.Object3D {
  const g = new THREE.Group();
  g.add(makePowerGear(kind, true));
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.6, 0.78, 32),
    new THREE.MeshBasicMaterial({ color: '#9ff0ff', transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  halo.userData.halo = true;
  g.add(halo);
  return g;
}

/** The power-up's own object: worn by the runner, or (small) as a pickup. */
export function makePowerGear(kind: import('./content').PowerKind, pickup = false): THREE.Object3D {
  const g = new THREE.Group();
  const sc = pickup ? 0.45 : 1;
  if (kind === 'umbrella') {
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.1, 0.5, 12, 1, true), std('#e8664f', 0.6, { side: THREE.DoubleSide }));
    canopy.position.y = pickup ? 0.3 : 2.75;
    const stick = box(0.04, 1.0, 0.04, std('#222'), 0, pickup ? -0.2 : 2.25, 0, false);
    g.add(canopy, stick);
  } else if (kind === 'cart') {
    const wire = std('#c9ced3', 0.3, { metalness: 0.9 });
    g.add(box(1.1, 0.05, 1.3, wire, 0, 0.45, 0), box(1.1, 0.5, 0.05, wire, 0, 0.7, 0.65), box(1.1, 0.5, 0.05, wire, 0, 0.7, -0.65));
    for (const x of [-0.55, 0.55]) g.add(box(0.05, 0.5, 1.3, wire, x, 0.7, 0));
    g.add(box(1.2, 0.08, 0.08, std('#c0392b', 0.5), 0, 1.15, 0.75));
    for (const x of [-0.45, 0.45]) for (const z of [-0.5, 0.5]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 10), std('#111', 0.8));
      w.rotation.z = Math.PI / 2;
      w.position.set(x, 0.11, z);
      g.add(w);
    }
  } else if (kind === 'magnet') {
    const red = std('#d0312d', 0.4);
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.12, 10, 20, Math.PI), red);
    arc.position.y = pickup ? 0.1 : 2.3;
    g.add(arc);
    for (const x of [-0.35, 0.35]) g.add(box(0.24, 0.25, 0.24, std('#ddd', 0.3, { metalness: 0.8 }), x, (pickup ? 0.1 : 2.3) - 0.12, 0, false));
  } else if (kind === 'suit') {
    const black = std('#111', 0.5);
    g.add(box(0.7, 0.8, 0.3, black, 0, pickup ? 0 : 1.3, 0), box(0.1, 0.5, 0.02, std('#fff', 0.6), 0, pickup ? 0.05 : 1.35, 0.16, false));
    if (pickup) g.add(box(0.6, 0.12, 0.24, std('#111', 0.2, { metalness: 0.5 }), 0, 0.55, 0.1, false));
  } else if (kind === 'mallet') {
    // A big wooden Agency mallet, held over the shoulder (the world swings it).
    const m = new THREE.Group();
    const handle = box(0.07, 1.1, 0.07, std('#8a5a2b', 0.7), 0, 0.55, 0);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.6, 16), std('#c9a24a', 0.5));
    head.rotation.z = Math.PI / 2;
    head.position.y = 1.1;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.08, 16), std('#222', 0.5));
    band.rotation.z = Math.PI / 2;
    band.position.y = 1.1;
    m.add(handle, head, band);
    if (!pickup) {
      m.position.set(0.3, 1.3, 0);
      m.rotation.x = 0.4;
      g.userData.swing = m;
    }
    g.add(m);
  } else {
    // Paper airplane.
    const paper = std('#fafafa', 0.8, { side: THREE.DoubleSide });
    const wing = new THREE.Shape();
    wing.moveTo(0, -1.2);
    wing.lineTo(1.0, 0.6);
    wing.lineTo(0, 0.3);
    wing.lineTo(-1.0, 0.6);
    wing.closePath();
    const w = new THREE.Mesh(new THREE.ShapeGeometry(wing), paper);
    w.rotation.x = -Math.PI / 2;
    w.position.y = pickup ? 0 : -0.05;
    g.add(w);
  }
  g.scale.setScalar(sc);
  return g;
}

// ---------- rare collectibles ----------

export function makeSpecial(kind: SpecialKind): THREE.Object3D {
  const g = new THREE.Group();
  if (kind === 'parcel') {
    g.add(box(0.6, 0.45, 0.6, M.gold, 0, 0, 0));
    g.add(box(0.62, 0.47, 0.12, M.ribbon, 0, 0, 0, false), box(0.12, 0.47, 0.62, M.ribbon, 0, 0, 0, false));
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.035, 6, 12), M.ribbon);
    bow.position.y = 0.27;
    g.add(bow);
  } else {
    const stripes = once('sock', () => {
      const c = document.createElement('canvas');
      c.width = 32;
      c.height = 128;
      const x = c.getContext('2d')!;
      for (let i = 0; i < 8; i++) {
        x.fillStyle = ['#ff5a5f', '#ffd23f', '#3db6e8', '#ffffff'][i % 4];
        x.fillRect(0, i * 16, 32, 16);
      }
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    });
    const mat = std('#fff', 0.9, { map: stripes, emissive: '#ffffff', emissiveMap: stripes, emissiveIntensity: 0.25 });
    const leg = cap(0.16, 0.55, mat);
    leg.position.y = 0.15;
    const foot = cap(0.15, 0.3, mat);
    foot.rotation.x = Math.PI / 2;
    foot.position.set(0, -0.28, 0.17);
    g.add(leg, foot);
  }
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.7, 32),
    new THREE.MeshBasicMaterial({ color: '#fff3a8', transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  halo.userData.halo = true;
  g.add(halo);
  return g;
}

// ---------- bosses ----------

export function makeGolfCart(): THREE.Group {
  const g = new THREE.Group();
  const L = 2.6;
  // Origin at the cart's rear (the end facing the runner), extends to -z.
  g.add(box(1.4, 0.5, L, M.cartBody, 0, 0.45, -L / 2));
  for (const z of [-0.4, -L + 0.4]) for (const x of [-0.65, 0.65]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 14), M.tire);
    w.rotation.z = Math.PI / 2;
    w.position.set(x, 0.22, z);
    g.add(w);
  }
  for (const z of [-0.25, -L + 0.25]) for (const x of [-0.62, 0.62]) g.add(box(0.05, 1.3, 0.05, M.binLid, x, 1.35, z, false));
  g.add(box(1.5, 0.08, L + 0.1, M.cartRoof, 0, 2.02, -L / 2));
  const banner = once('pitch', () => tex.sign(['LIMITED TIME!', 'Gutters · Solar · Knives'], '#ffd23f', '#1a2230', 512, 160));
  const b = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 0.42), std('#fff', 0.7, { map: banner, side: THREE.DoubleSide }));
  b.position.set(0, 1.8, 0.03);
  g.add(b);
  // The salesman on the rear-facing seat, clipboard held out to you.
  const s = makeSalesman();
  s.scale.setScalar(0.8);
  s.position.set(0, 0.35, -0.75);
  g.add(s);
  const board = box(0.9, 0.06, 0.7, M.wood, 0, 0.95, 0.15);
  const sheet = box(0.75, 0.01, 0.55, M.paper, 0, 0.99, 0.15, false);
  g.add(board, sheet);
  g.userData.salesman = s;
  g.userData.board = board;
  return g;
}

export class TvScreen {
  readonly canvas = document.createElement('canvas');
  readonly texture: THREE.CanvasTexture;
  private text = '';
  constructor() {
    this.canvas.width = 1024;
    this.canvas.height = 576;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.draw('ARE YOU STILL WATCHING?', 0, 3, 3);
  }
  draw(text: string, glitch: number, hp: number, max: number) {
    const key = `${text}|${glitch > 0.3}|${hp}`;
    if (key === this.text) return;
    this.text = key;
    const g = this.canvas.getContext('2d')!;
    const skip = text.startsWith('SKIP');
    g.fillStyle = text === '@alien' ? '#0a1a10' : text ? (skip ? '#0b2a12' : '#0d1a3a') : '#050506';
    g.fillRect(0, 0, 1024, 576);
    this.texture.needsUpdate = true;
    if (!text) return;
    if (text === '@alien') {
      // The mask is off: a Grabber, caught on its own camera.
      g.fillStyle = '#9fb8a8';
      g.beginPath();
      g.ellipse(512, 270, 170, 210, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#0a0a0c';
      for (const s of [-1, 1]) {
        g.beginPath();
        g.ellipse(512 + s * 75, 250, 70, 38, s * 0.5, 0, Math.PI * 2);
        g.fill();
      }
      g.beginPath();
      g.ellipse(512, 380, 24, 30, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#7dffa0';
      g.font = '900 52px "Segoe UI", system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText('…HELLO, EARTHLING', 512, 540);
      return;
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = skip ? '#7dffa0' : '#9fd3ff';
    g.font = `900 ${skip ? 130 : 80}px "Segoe UI", system-ui, sans-serif`;
    g.fillText(text, 512, 260, 960);
    // Remaining "episodes" (boss health).
    for (let i = 0; i < max; i++) {
      g.fillStyle = i < hp ? '#ff3d7f' : '#2a2f40';
      g.fillRect(352 + i * 110, 470, 90, 26);
    }
    if (glitch > 0.3) {
      for (let i = 0; i < 18; i++) {
        g.fillStyle = ['#ff3d7f', '#3df5ff', '#ffffff'][i % 3];
        g.fillRect(0, Math.random() * 576, 1024, 6 + Math.random() * 20);
      }
    }
    this.texture.needsUpdate = true;
  }
}

export function makeBossTv(screen: TvScreen): THREE.Group {
  const g = new THREE.Group();
  g.add(box(40, 23, 1.2, std('#0a0a0c', 0.3), 0, 26, 0));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(38, 21), std('#fff', 0.2, { map: screen.texture, emissive: '#ffffff', emissiveMap: screen.texture, emissiveIntensity: 1 }));
  scr.position.set(0, 26, 0.65);
  g.add(scr);
  g.add(box(12, 1.2, 8, std('#222', 0.4), 0, 0.6, 0), box(2, 14, 1.5, std('#222', 0.4), 0, 7.5, -0.5));
  const light = new THREE.PointLight('#6fb6ff', 2500, 120, 1.4);
  light.position.set(0, 20, 12);
  g.add(light);
  g.userData.light = light;
  return g;
}

// ---------- chasers ----------

/** The Late Fee: a walking past-due envelope with grabby arms. Faces -z (toward the runner ahead). */
export function makeLateFee(): THREE.Group {
  const g = new THREE.Group();
  const paper = std('#f3ead6', 0.85);
  const ink = std('#1a1a1a', 0.5);
  const stamp = once('pastdue', () => tex.sign(['PAST DUE', 'FINAL NOTICE'], '#f3ead6', '#c0262d', 512, 360));
  const body = new THREE.Group();
  body.position.y = 1.0;
  g.add(body);
  const env = box(1.5, 1.05, 0.22, [paper, paper, paper, paper, std('#fff', 0.8, { map: stamp }), std('#fff', 0.8, { map: stamp })], 0, 0, 0);
  body.add(env);
  // Envelope flap (a triangle) on the side facing the runner, with the eyes.
  const flapShape = new THREE.Shape();
  flapShape.moveTo(-0.75, 0.52);
  flapShape.lineTo(0.75, 0.52);
  flapShape.lineTo(0, -0.1);
  flapShape.closePath();
  const flap = new THREE.Mesh(new THREE.ShapeGeometry(flapShape), std('#e6dcc4', 0.85, { side: THREE.DoubleSide }));
  flap.position.z = -0.115;
  flap.rotation.y = Math.PI;
  body.add(flap);
  for (const x of [-0.25, 0.25]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), std('#ffffff', 0.3));
    eye.position.set(x, 0.05, -0.14);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), ink);
    pupil.position.set(x, 0.03, -0.24);
    const brow = box(0.22, 0.04, 0.03, ink, x, 0.2, -0.15, false);
    brow.rotation.z = x < 0 ? -0.35 : 0.35;
    body.add(eye, pupil, brow);
  }
  const arms = [-1, 1].map((s) => {
    const a = cap(0.05, 0.6, ink);
    a.geometry.translate(0, -0.35, 0);
    a.position.set(s * 0.72, 0.15, 0);
    body.add(a);
    return a;
  });
  const legs = [-1, 1].map((s) => {
    const l = cap(0.055, 0.6, ink);
    l.geometry.translate(0, -0.35, 0);
    l.position.set(s * 0.3, -0.5, 0);
    body.add(l);
    return l;
  });
  g.userData = { body, arms, legs };
  return g;
}

/** The Robo-Vac: a (giant, to you) robot vacuum with a bumper and a mean blue eye. */
export function makeRoboVac(): THREE.Group {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.4, 0.8, 48), std('#2b2f36', 0.3, { metalness: 0.3 }));
  shell.position.y = 0.5;
  shell.castShadow = true;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 0.08, 48), std('#3b414b', 0.2, { metalness: 0.5 }));
  top.position.y = 0.94;
  const bumper = new THREE.Mesh(new THREE.TorusGeometry(2.38, 0.12, 8, 48, Math.PI), std('#111', 0.6));
  bumper.rotation.set(Math.PI / 2, 0, 0);
  bumper.position.y = 0.5;
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 10), std('#7fd3ff', 0.2, { emissive: '#3fb6ff', emissiveIntensity: 2 }));
  eye.position.set(0, 0.8, -2.05);
  const brushes = [-1, 1].map((s) => {
    const b = new THREE.Group();
    b.position.set(s * 1.6, 0.15, -1.6);
    for (let i = 0; i < 6; i++) {
      const bristle = box(0.06, 0.03, 0.9, std('#d0d0d0', 0.8), 0, 0, -0.45, false);
      bristle.rotation.y = (i / 6) * Math.PI * 2;
      b.add(bristle);
    }
    g.add(b);
    return b;
  });
  const lidar = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.3, 20), std('#111', 0.4));
  lidar.position.set(0, 1.1, 0.6);
  g.add(shell, top, bumper, eye, lidar);
  g.userData = { brushes, eye };
  return g;
}

// ---------- boss bodies (lane-sized: you interact with them) ----------

function screenMat(screen: TvScreen) {
  return std('#fff', 0.2, { map: screen.texture, emissive: '#ffffff', emissiveMap: screen.texture, emissiveIntensity: 1 });
}

/** The Smart TV on a wheeled stand. Origin at its rear (toward you), top at 3.6 m. */
export function makeTvOnStand(screen: TvScreen): THREE.Group {
  const g = new THREE.Group();
  const black = std('#0c0c0e', 0.3);
  g.add(rbox(2.3, 1.55, 0.2, 0.05, black, 0, 2.82, -1.0));
  const s = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.35), screenMat(screen));
  s.position.set(0, 2.82, -0.89);
  s.rotation.y = 0;
  g.add(s);
  // Power button on top: the thing you land on.
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 18), std('#e33', 0.3, { emissive: '#ff2020', emissiveIntensity: 1.2 }));
  btn.position.set(0, 3.62, -1.0);
  g.add(btn);
  g.add(box(0.18, 2.0, 0.18, std('#333', 0.4, { metalness: 0.6 }), 0, 1.05, -1.0));
  g.add(box(1.8, 0.12, 1.6, std('#333', 0.4, { metalness: 0.6 }), 0, 0.2, -1.0));
  for (const x of [-0.8, 0.8]) for (const z of [-0.3, -1.7]) {
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), std('#111', 0.5));
    w.position.set(x, 0.14, z);
    g.add(w);
  }
  const light = new THREE.PointLight('#6fb6ff', 120, 18, 1.6);
  light.position.set(0, 2.8, 0.6);
  g.add(light);
  g.userData.light = light;
  return g;
}

/** The Fridge: lane-sized, a hinged door with a screen on it. Origin at its front (facing you). */
export function makeFridgeBoss(screen: TvScreen): THREE.Group {
  const g = new THREE.Group();
  const white = new THREE.MeshPhysicalMaterial({ color: '#f4f6f7', roughness: 0.2, clearcoat: 1 });
  g.add(rbox(2.0, 4.2, 1.6, 0.12, white, 0, 2.1, -0.8));
  // The door pivots on one side; the world turns `hinge` toward the open side.
  const hinge = new THREE.Group();
  hinge.position.set(1.0, 0, 0.02);
  const door = rbox(2.0, 4.1, 0.14, 0.06, white, -1.0, 2.1, 0.07);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.65), screenMat(screen));
  scr.position.set(-1.0, 3.2, 0.15);
  const handle = box(0.08, 1.2, 0.12, std('#c9ced3', 0.2, { metalness: 0.9 }), -1.8, 2.3, 0.2, false);
  hinge.add(door, scr, handle);
  g.add(hinge);
  g.userData.hinge = hinge;
  // Shelves, a sad lettuce, and someone who has been living in there.
  const shelf = std('#dfe8ee', 0.3, { transparent: true, opacity: 0.8 });
  for (const y of [1.2, 2.2, 3.2]) g.add(box(1.8, 0.05, 1.3, shelf, 0, y, -0.85, false));
  const lettuce = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), std('#6ab04c', 0.8));
  lettuce.position.set(-0.5, 1.5, -0.7);
  const resident = alienHead(1.1);
  resident.position.set(0.3, 2.65, -0.5);
  resident.visible = false;
  g.add(lettuce, resident);
  g.userData.resident = resident;
  return g;
}

/** The Bills: a blue mailbox monster, flag up, stuffed with envelopes, a screen for a face. Faces +z. */
export function makeBillsBoss(screen: TvScreen): THREE.Group {
  const g = new THREE.Group();
  const blue = std('#2b4a8a', 0.4, { metalness: 0.3 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 3.2, 28, 1, false, 0, Math.PI), blue);
  body.rotation.set(Math.PI / 2, 0, Math.PI / 2);
  body.position.set(0, 2.6, 0);
  g.add(body, box(3.2, 2.6, 3.2, blue, 0, 1.3, 0));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.1), screenMat(screen));
  scr.position.set(0, 2.5, -1.62);
  scr.rotation.y = Math.PI;
  g.add(scr);
  g.add(box(0.15, 1.6, 0.15, std('#c0262d', 0.5), 1.7, 3.0, 0), box(0.8, 0.5, 0.08, std('#c0262d', 0.5), 2.1, 3.6, 0));
  for (let i = 0; i < 6; i++) {
    const e = box(0.9, 0.04, 0.6, std('#f3ead6', 0.8), -1 + i * 0.4, 1.6 + (i % 2) * 0.15, -1.7, false);
    e.rotation.z = (i - 3) * 0.15;
    g.add(e);
  }
  for (const x of [-1, 1]) {
    const leg = box(0.3, 1.2, 0.3, std('#1a1a1a', 0.6), x, -0.2, 0);
    g.add(leg);
  }
  g.position.y = 0.6;
  return g;
}

// ---------- the invasion ----------

const ALIEN = {
  skin: std('#9fb8a8', 0.45),
  eye: std('#0a0a0c', 0.05, { metalness: 0.3 }),
  coat: std('#8a6a44', 0.85),
  hat: std('#3b2f25', 0.7),
  beam: new THREE.MeshBasicMaterial({ color: '#b8f5ff', transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  ring: new THREE.MeshBasicMaterial({ color: '#7fe6ff', transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  hull: std('#b8c0c8', 0.25, { metalness: 0.85 }),
};

/** A Grabber's head: big, grey-green, huge black eyes. Faces +z. */
function alienHead(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 16), ALIEN.skin);
  head.scale.set(1, 1.2, 0.95);
  head.castShadow = true;
  g.add(head);
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), ALIEN.eye);
    e.scale.set(1.1, 0.6, 0.5);
    e.rotation.z = s * 0.5;
    e.position.set(s * 0.12, 0.02, 0.24);
    g.add(e);
  }
  for (const s of [-1, 1]) {
    const a = box(0.025, 0.25, 0.025, ALIEN.skin, s * 0.12, 0.42, 0, false);
    a.rotation.z = s * -0.35;
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), std('#ff5a7a', 0.3, { emissive: '#ff3a5a', emissiveIntensity: 1 }));
    tip.position.set(s * 0.17, 0.55, 0);
    g.add(a, tip);
  }
  g.scale.setScalar(scale);
  return g;
}

/** A Grabber in a terrible human disguise: trench coat, hat, fake moustache, name tag. Faces +z. */
export function makeGrabber(): THREE.Group {
  const m = model('characters/character-alien', { h: 1.55, anchor: 'center' });
  if (m) {
    // The Kenney alien walking at you, in a hat and a "HELLO I AM DAVE" tag.
    const g = new THREE.Group();
    g.add(m);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 18), ALIEN.hat);
    brim.position.y = 1.55;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.2, 16), ALIEN.hat);
    crown.position.y = 1.66;
    const tag = once('dave', () => tex.sign(['HELLO', 'I AM DAVE'], '#ffffff', '#c0262d', 128, 96));
    const t = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.17), std('#fff', 0.7, { map: tag }));
    t.position.set(0.1, 0.95, 0.24);
    g.add(brim, crown, t);
    g.userData.mixer = m.userData.mixer;
    g.userData.walker = m;
    return g;
  }
  const g = new THREE.Group();
  const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 1.1, 14), ALIEN.coat);
  coat.position.y = 0.75;
  coat.castShadow = true;
  g.add(coat);
  for (const s of [-1, 1]) g.add(box(0.1, 0.25, 0.12, ALIEN.skin, s * 0.14, 0.12, 0.02));
  const head = alienHead();
  head.position.y = 1.55;
  g.add(head);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 18), ALIEN.hat);
  brim.position.y = 1.82;
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.2, 16), ALIEN.hat);
  crown.position.y = 1.93;
  const stache = box(0.22, 0.05, 0.04, std('#2a1a10', 0.8), 0, 1.44, 0.3, false);
  const tag = once('dave', () => tex.sign(['HELLO', 'I AM DAVE'], '#ffffff', '#c0262d', 128, 96));
  const t = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.16), std('#fff', 0.7, { map: tag }));
  t.position.set(0.1, 1.0, 0.33);
  g.add(brim, crown, stache, t);
  for (const s of [-1, 1]) {
    const arm = cap(0.06, 0.4, ALIEN.coat);
    arm.position.set(s * 0.36, 0.95, 0.12);
    arm.rotation.x = -1.0;
    g.add(arm);
  }
  g.userData.head = head;
  return g;
}

/** Three Grabbers stacked in one very long trench coat. Faces +z. Slide under it. */
export function makeGrabStack(): THREE.Group {
  const g = new THREE.Group();
  const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.5, 2.2, 16, 1, true), ALIEN.coat);
  coat.position.y = 1.15 + 1.1 + 0.05;
  coat.castShadow = true;
  g.add(coat);
  // The bottom two peek out under the coat; you slide under the gap between their legs.
  for (const [x, y] of [[-0.25, 1.25], [0.25, 1.35]] as const) {
    const h = alienHead(0.6);
    h.position.set(x, y, 0.2);
    g.add(h);
  }
  const top = alienHead(1.05);
  top.position.y = 3.65;
  g.add(top);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 18), ALIEN.hat);
  brim.position.y = 3.98;
  g.add(brim);
  for (const s of [-1, 1]) g.add(box(0.08, 1.15, 0.08, ALIEN.skin, s * 0.7, 0.58, 0));
  g.userData.head = top;
  return g;
}

/** A little saucer with a tractor beam down to the lane, and a warning ring on the road. */
export function makeBeam(len: number, indoor = false): THREE.Group {
  const g = new THREE.Group();
  const ufo = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.SphereGeometry(1.4, 24, 10), ALIEN.hull);
  hull.scale.set(1, 0.24, 1);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.6, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), std('#9fe8ff', 0.05, { transparent: true, opacity: 0.85 }));
  dome.position.y = 0.2;
  ufo.add(hull, dome);
  const pilot = alienHead(0.6);
  pilot.position.y = 0.35;
  ufo.add(pilot);
  ufo.position.set(0, indoor ? 4.6 : 5.4, -len / 2);
  g.add(ufo);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.0, indoor ? 4.6 : 5.4, 20, 1, true), ALIEN.beam);
  col.position.set(0, (indoor ? 4.6 : 5.4) / 2, -len / 2);
  g.add(col);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.05, 28), ALIEN.ring);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, 0.04, -len / 2);
  g.add(ring);
  g.userData.ufo = ufo;
  g.userData.beam = col;
  return g;
}

/** A neighbour being lifted up a beam: run through it to pull them out. */
export function makeAbductee(): THREE.Group {
  const g = makeBeam(1.2);
  const p = makePerson({ top: ['#e67e22', '#3db6e8', '#c0392b'][(Math.random() * 3) | 0], legs: '#333', hair: '#5a3a22' });
  p.position.set(0, 0.9, -0.6);
  p.rotation.x = 0.15;
  const up = p.userData.upper as THREE.Group;
  for (const s of [-1, 1]) {
    const a = cap(0.06, 0.4, p.userData.top);
    a.position.set(s * 0.25, 0.8, 0);
    a.rotation.z = s * 2.6;
    up.add(a);
  }
  g.add(p);
  g.userData.person = p;
  g.userData.lifting = true;
  return g;
}

/** A scout alien your size (indoors), riding a toy car at you. */
export function makeScout(len: number): THREE.Group {
  const g = new THREE.Group();
  const car = rbox(1.3, 0.4, len, 0.15, std('#8e44ad', 0.3, { metalness: 0.3 }), 0, 0.3, -len / 2);
  g.add(car);
  for (const z of [-0.3, -(len - 0.3)]) for (const x of [-0.6, 0.6]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.12, 12), M.tire);
    w.rotation.z = Math.PI / 2;
    w.position.set(x, 0.15, z);
    g.add(w);
  }
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.4, 10), ALIEN.skin);
  body.position.set(0, 0.7, -len / 2);
  const head = alienHead(0.75);
  head.position.set(0, 1.05, -len / 2);
  g.add(body, head);
  g.userData.head = head;
  return g;
}

// ---------- story moments ----------

/** The Agency's unmarked black van. Faces -z (drives your way). */
export function makeAgencyVan(): THREE.Group {
  const g = new THREE.Group();
  const black = std('#0e1014', 0.2, { metalness: 0.5 });
  g.add(rbox(2.0, 1.6, 5.6, 0.25, black, 0, 1.15, -2.8));
  g.add(rbox(1.9, 0.9, 1.4, 0.3, black, 0, 0.8, -6.1));
  const tint = std('#05070a', 0.05, { metalness: 0.8 });
  g.add(box(2.02, 0.5, 2.0, tint, 0, 1.6, -4.6, false), box(1.7, 0.45, 0.05, tint, 0, 1.15, -6.82, false));
  g.add(box(0.03, 0.8, 0.03, std('#888', 0.3, { metalness: 0.9 }), 0.6, 2.35, -1.2, false));
  for (const z of [-1.0, -5.2]) for (const x of [-0.98, 0.98]) g.add(realWheel(0.36, 0.26, x, z));
  // Agent Monday leaning out of the window, shades on.
  const agent = makePerson({ top: '#111', legs: '#111', skin: '#c99474', hair: '#111' });
  agent.scale.setScalar(0.7);
  agent.position.set(1.15, 0.6, -4.2);
  agent.rotation.y = Math.PI / 2;
  const shades = box(0.3, 0.07, 0.05, std('#000', 0.1), 0, 0.98, 0.14, false);
  (agent.userData.upper as THREE.Group).add(shades);
  g.add(agent);
  return g;
}

/** The Mothership (big, slow, rude). */
export function makeMothership(): THREE.Group {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.SphereGeometry(30, 48, 16), std('#8f98a3', 0.3, { metalness: 0.8 }));
  hull.scale.set(1, 0.18, 1);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(30, 1.5, 10, 64), std('#5a636d', 0.4, { metalness: 0.7 }));
  ring.rotation.x = Math.PI / 2;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(11, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), std('#9fe8ff', 0.05, { transparent: true, opacity: 0.8 }));
  dome.position.y = 4;
  g.add(hull, ring, dome);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 6), std('#fff', 0.3, { emissive: i % 2 ? '#7cf' : '#ff6', emissiveIntensity: 2 }));
    l.position.set(Math.cos(a) * 28, -1.5, Math.sin(a) * 28);
    g.add(l);
  }
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(6, 14, 60, 32, 1, true),
    new THREE.MeshBasicMaterial({ color: '#b8f5ff', transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  beam.position.y = -30;
  g.add(beam);
  return g;
}

/** An alien head to put on a beaten boss (the reveal). */
export function makeRevealHead(): THREE.Group {
  return alienHead(1.1);
}

// ---------- moments ----------

/**
 * The end of the street: your own front door, with a pet door you run through
 * while the Agency shrink ray takes you down to 1/30. Faces +z, front at z = 0.
 */
export function makeFrontDoor(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'frontDoor';
  const siding = std('#d8c9a8', 0.9);
  const trim = std('#f6f2ea', 0.5);
  g.add(box(46, 9, 1, siding, 0, 4.5, -0.5));
  // Roof edge, windows, the door, a porch light.
  g.add(box(48, 0.5, 2, std('#6a4b3a', 0.8), 0, 9.1, -0.2, false));
  for (const x of [-7, 7]) {
    g.add(box(2.4, 1.8, 0.2, std('#9fc3d6', 0.1, { metalness: 0.3 }), x, 4.4, 0.05, false));
    g.add(box(2.7, 0.2, 0.3, trim, x, 3.4, 0.1, false));
  }
  g.add(box(1.5, 2.6, 0.2, trim, 0, 1.3, 0.05, false));
  g.add(box(1.2, 2.3, 0.15, std('#2f6e5a', 0.5), 0, 1.15, 0.12, false));
  g.add(box(0.08, 0.08, 0.1, std('#d9b44a', 0.2, { metalness: 1 }), 0.45, 1.15, 0.22, false));
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), std('#fff', 0.3, { emissive: '#ffd27a', emissiveIntensity: 2 }));
  lamp.position.set(1.05, 2.1, 0.25);
  g.add(lamp);
  // The pet door: a dark hole with a swinging flap, warm light beyond.
  g.add(box(0.62, 0.06, 0.2, trim, 0, 0.5, 0.2, false), box(0.06, 0.5, 0.2, trim, -0.31, 0.27, 0.2, false), box(0.06, 0.5, 0.2, trim, 0.31, 0.27, 0.2, false));
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.44), new THREE.MeshBasicMaterial({ color: '#ffe8b8' }));
  glow.position.set(0, 0.25, 0.13);
  g.add(glow);
  const flap = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.44), std('#b9a37a', 0.4, { side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
  flap.geometry.translate(0, -0.22, 0);
  flap.position.set(0, 0.47, 0.19);
  g.add(flap);
  g.userData.flap = flap;
  const mat = once('welcome', () => tex.sign(['WELCOME', '(mostly)'], '#8a5a3a', '#f2e2c4', 256, 128));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), std('#fff', 1, { map: mat }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(0, 0.02, 0.7);
  g.add(m);
  return g;
}

/** The Grabbers' street scanner: a small saucer with a red search fan that sweeps the road. */
export function makeScanner(): THREE.Group {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.SphereGeometry(1.1, 24, 10), std('#9aa3ad', 0.25, { metalness: 0.85 }));
  hull.scale.set(1, 0.3, 1);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 10), std('#300', 0.2, { emissive: '#ff2a2a', emissiveIntensity: 3 }));
  eye.position.y = -0.25;
  eye.name = 'eye';
  g.add(hull, eye);
  // The fan: a flat wedge of red light from the eye down to the road, swept about the eye.
  const fan = new THREE.Group();
  fan.name = 'fan';
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(-1.6, -7);
  shape.lineTo(1.6, -7);
  shape.lineTo(0, 0);
  const wedge = new THREE.Mesh(
    new THREE.ShapeGeometry(shape),
    new THREE.MeshBasicMaterial({ color: '#ff3030', transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  fan.add(wedge);
  // Where it looks: a red spot on the road at the tip of the fan.
  const spot = new THREE.Mesh(
    new THREE.CircleGeometry(1.0, 24),
    new THREE.MeshBasicMaterial({ color: '#ff3030', transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  spot.rotation.x = -Math.PI / 2;
  spot.position.y = -6.95;
  spot.scale.set(1.6, 1, 1);
  fan.add(spot);
  fan.position.y = -0.25;
  g.add(fan);
  const tag = once('scanner', () => tex.sign(['NEIGHBOURHOOD', 'WATCH'], '#1d2026', '#ff5a5a', 256, 96));
  const t = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.52), std('#fff', 0.6, { map: tag, side: THREE.DoubleSide }));
  t.position.set(0, 0.55, 0);
  g.add(t);
  g.visible = false;
  return g;
}

/**
 * The house cat at 1/30 scale: a head the size of a garage, peering over a cushion,
 * with eyes that sweep the rug. Its gaze is a yellow spot on the floor (`gaze`).
 */
export function makeCat(): THREE.Group {
  const g = new THREE.Group();
  const fur = std('#d88a3e', 0.9);
  const furLight = std('#f3d9b5', 0.9);
  const dark = std('#2a1c12', 0.6);
  const head = new THREE.Group();
  head.name = 'head';
  const skull = new THREE.Mesh(new THREE.SphereGeometry(5, 32, 20), fur);
  skull.scale.set(1.15, 0.9, 0.9);
  skull.castShadow = true;
  head.add(skull);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(1.9, 3.6, 4), fur);
    ear.position.set(s * 3.4, 4.3, -0.4);
    ear.rotation.z = -s * 0.35;
    head.add(ear);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.4, 4), std('#f0a8a0', 0.8));
    inner.position.set(s * 3.3, 4.1, 0.5);
    inner.rotation.z = -s * 0.35;
    head.add(inner);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(1.25, 20, 14), std('#ffd23a', 0.2, { emissive: '#ffb400', emissiveIntensity: 1.4 }));
    eye.position.set(s * 2.1, 0.9, 3.75);
    eye.scale.z = 0.6;
    eye.name = 'eye';
    head.add(eye);
    const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.7, 0.3), dark);
    pupil.position.set(s * 2.1, 0.9, 4.45);
    pupil.name = 'pupil';
    head.add(pupil);
    for (const k of [-1, 0, 1]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.08, 0.08), std('#fff', 0.5));
      w.position.set(s * 4.6, -1.3 + k * 0.45, 3.6);
      w.rotation.z = s * k * 0.12;
      head.add(w);
    }
  }
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(1.9, 20, 12), furLight);
  muzzle.scale.set(1.3, 0.8, 0.8);
  muzzle.position.set(0, -1.4, 3.6);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), std('#e07a80', 0.5));
  nose.position.set(0, -0.7, 4.95);
  head.add(muzzle, nose);
  head.position.y = 6.5;
  g.add(head);
  // Front paws on the cushion, and the cushion it's hiding behind.
  for (const s of [-1, 1]) {
    const paw = new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 10), furLight);
    paw.scale.set(1, 0.6, 1.3);
    paw.position.set(s * 3.6, 2.2, 3.4);
    paw.name = s < 0 ? 'pawL' : 'pawR';
    g.add(paw);
  }
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(16, 2.4, 6), std('#6a7fb0', 0.9));
  cushion.position.set(0, 1.2, 2.2);
  cushion.castShadow = true;
  g.add(cushion);
  const gaze = new THREE.Mesh(
    new THREE.CircleGeometry(1.1, 24),
    new THREE.MeshBasicMaterial({ color: '#ffd23a', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  gaze.rotation.x = -Math.PI / 2;
  gaze.name = 'gaze';
  gaze.visible = false;
  g.userData.gaze = gaze;
  g.visible = false;
  return g;
}

/** A flopped teddy bear across the rug (you push it), Kenney's if loaded. Front at z = 0. */
export function makeTeddy(): THREE.Group {
  const g = new THREE.Group();
  const m = model('furniture/bear', { h: 2.6, anchor: 'rear' });
  if (m) g.add(m);
  else {
    const fur = std('#a0703f', 0.95);
    const body = new THREE.Mesh(new THREE.SphereGeometry(1.1, 18, 12), fur);
    body.position.set(0, 1.1, -1.1);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.75, 18, 12), fur);
    head.position.set(0, 2.4, -1.1);
    g.add(body, head);
  }
  const tag = once('teddy', () => tex.sign(['SHOVE', 'GENTLY'], '#ffe25a', '#3a3320', 256, 192));
  const n = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.45), std('#fff', 0.8, { map: tag }));
  n.position.set(0.25, 1.0, 0.08);
  g.add(n);
  return g;
}

/** A sign over one lane on two posts, for choices you answer by standing under one. */
export function makeChoiceSign(text: string, color: string): THREE.Group {
  const g = new THREE.Group();
  const post = std('#5a5f66', 0.5, { metalness: 0.6 });
  g.add(box(0.12, 3.4, 0.12, post, -0.95, 1.7, 0), box(0.12, 3.4, 0.12, post, 0.95, 1.7, 0));
  const words = text.split('|');
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.2, 0.08), std('#fff', 0.6, { map: tex.sign(words, color, '#ffffff', 512, 300) }));
  board.position.y = 3.6;
  board.castShadow = true;
  g.add(board);
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.4, 3), std(color, 0.4, { emissive: color, emissiveIntensity: 0.6 }));
  arrow.rotation.x = Math.PI;
  arrow.position.y = 2.8;
  arrow.name = 'arrow';
  g.add(arrow);
  return g;
}

/** A stalled hatchback across your lane (you push it) and roadworks closing the other two. */
export function makeStalledCar(): THREE.Group {
  const g = new THREE.Group();
  const car = model('cars/hatchback-sports', { w: 1.9, h: 1.3, len: 3.8, stretch: true, rotateY: Math.PI }) ?? makeCar(3.8);
  g.add(car);
  const hz = [-0.85, 0.85].map((x) => box(0.14, 0.1, 0.04, std('#f90', 0.4, { emissive: '#ffa000', emissiveIntensity: 1 }), x, 0.85, 0.04, false));
  g.add(...hz);
  g.userData.hazards = hz;
  const note = once('pushme', () => tex.sign(['PUSH', 'PLEASE'], '#ffe25a', '#3a3320', 256, 192));
  const n = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.42), std('#fff', 0.8, { map: note }));
  n.position.set(0.3, 0.95, 0.06);
  g.add(n);
  return g;
}

export function makeRoadworks(): THREE.Group {
  const g = new THREE.Group();
  const orange = std('#ff7a1a', 0.6);
  const white = std('#f4f4f0', 0.6);
  for (const x of [-0.7, 0, 0.7]) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.7, 12), orange);
    c.position.set(x, 0.35, 0.4);
    c.castShadow = true;
    g.add(c);
  }
  const sign = once('closed', () => tex.sign(['ROAD', 'CLOSED'], '#ff7a1a', '#ffffff', 256, 160));
  g.add(box(1.9, 0.5, 0.08, [white, white, white, white, std('#fff', 0.6, { map: sign }), white], 0, 1.0, 0));
  g.add(box(0.08, 0.8, 0.08, white, -0.85, 0.4, 0), box(0.08, 0.8, 0.08, white, 0.85, 0.4, 0));
  return g;
}
