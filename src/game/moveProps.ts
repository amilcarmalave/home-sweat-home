import * as THREE from 'three';
import type { KindId, MomentWho, Pose } from './content';
import { box, makeCat, makeGrabber, std } from './props';

/**
 * Meshes for the moves: pose walls with a cut-out to fit through, lava tiles, floor
 * moves, the things that chase you, nets and darts you shield, cardboard you punch,
 * and the big roofs you glide off. Same convention as props.ts: lane centre on the
 * floor, near edge at z = 0, depth toward -z.
 */

const LW = 2.1;
const ROAD = LW * 3 + 0.3;

const cache = new Map<string, THREE.Texture>();
function canvas(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.Texture {
  let t = cache.get(key);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}

/**
 * A person in a pose, front view, centred at (cx, base) and `h` px tall. Drawn as thick
 * strokes so it reads at a distance (and cuts a clean hole).
 */
export function drawFigure(g: CanvasRenderingContext2D, pose: Pose, cx: number, base: number, h: number, pad = 0) {
  const u = h / 10;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const line = (pts: [number, number][], w: number) => {
    g.lineWidth = w * u + pad * 2;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(cx + x * u, base - y * u) : g.moveTo(cx + x * u, base - y * u)));
    g.stroke();
  };
  const head = (x: number, y: number) => {
    g.beginPath();
    g.arc(cx + x * u, base - y * u, 1.05 * u + pad, 0, Math.PI * 2);
    g.fill();
  };
  if (pose === 'crouch') {
    // Tucked low: knees up, arms round them.
    head(0, 4.6);
    line([[0, 3.6], [0, 1.9]], 2.1);
    line([[-0.6, 1.8], [-1.5, 1.2], [-0.9, 0.2]], 1.2);
    line([[0.6, 1.8], [1.5, 1.2], [0.9, 0.2]], 1.2);
    line([[-0.8, 3.2], [-1.8, 2.2], [-1.2, 1.4]], 0.9);
    line([[0.8, 3.2], [1.8, 2.2], [1.2, 1.4]], 0.9);
    return;
  }
  head(0, 8.9);
  line([[0, 7.8], [0, 4.6]], 2.1);
  line([[-0.5, 4.6], [-1.0, 0.2]], 1.15);
  line([[0.5, 4.6], [1.0, 0.2]], 1.15);
  if (pose === 'up') {
    line([[-0.8, 7.4], [-2.0, 9.4], [-2.4, 11.2]], 0.95);
    line([[0.8, 7.4], [2.0, 9.4], [2.4, 11.2]], 0.95);
  } else if (pose === 'out') {
    line([[-0.8, 7.4], [-3.0, 7.5], [-5.0, 7.6]], 0.95);
    line([[0.8, 7.4], [3.0, 7.5], [5.0, 7.6]], 0.95);
  } else {
    // Shield: forearms up together in front of the face.
    line([[-0.9, 7.3], [-1.7, 6.2], [-0.35, 8.9]], 0.95);
    line([[0.9, 7.3], [1.7, 6.2], [0.35, 8.9]], 0.95);
  }
}

const WALL_H = 3.3;
const PX = 150; // px per metre on wall textures

/** How each kind of pose wall looks. */
const WALL_LOOK: Partial<Record<MomentWho, { fill: (g: CanvasRenderingContext2D, w: number, h: number) => void; glow?: boolean; edge: string }>> = {
  hedge: {
    edge: '#d9f0a8',
    fill: (g, w, h) => {
      g.fillStyle = '#3f7a2c';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) {
        g.fillStyle = ['#356b25', '#4d8f37', '#2f5e20', '#5aa041'][i % 4];
        g.beginPath();
        g.arc(Math.random() * w, Math.random() * h, 4 + Math.random() * 9, 0, Math.PI * 2);
        g.fill();
      }
    },
  },
  cardboard: {
    edge: '#7a5a34',
    fill: (g, w, h) => {
      g.fillStyle = '#c49a64';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#a77f4c';
      g.lineWidth = 3;
      for (let x = 0; x < w; x += 16) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, h);
        g.stroke();
      }
      g.fillStyle = '#3a2a1a';
      g.font = `bold ${PX * 0.32}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.fillText('NEIGHBOURHOOD WATCH · SHAPE CHECK', w / 2, PX * 0.42);
    },
  },
  laser: {
    edge: '#ffe0e0',
    glow: true,
    fill: (g, w, h) => {
      g.fillStyle = 'rgba(255,40,40,0.38)';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,90,90,0.9)';
      g.lineWidth = 4;
      for (let y = 10; y < h; y += 34) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y);
        g.stroke();
      }
      g.fillStyle = 'rgba(255,220,220,0.95)';
      g.font = `bold ${PX * 0.3}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.fillText('SCANNING FOR: LAWN ORNAMENTS', w / 2, PX * 0.4);
    },
  },
  blanket: {
    edge: '#ffffff',
    fill: (g, w, h) => {
      const c = ['#d36b8f', '#f2d36b', '#6bb0d3', '#8fd36b'];
      const s = 60;
      for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) {
        g.fillStyle = c[((x / s) + (y / s) * 3) % 4];
        g.fillRect(x, y, s, s);
      }
      g.strokeStyle = 'rgba(255,255,255,0.6)';
      g.setLineDash([8, 8]);
      g.lineWidth = 3;
      for (let y = 0; y < h; y += s) g.strokeRect(0, y, w, s);
    },
  },
  tv: {
    edge: '#ffffff',
    glow: true,
    fill: (g, w, h) => {
      g.fillStyle = 'rgba(60,200,255,0.42)';
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(160,245,255,0.7)';
      for (let y = 0; y < h; y += 8) g.fillRect(0, y, w, 2);
    },
  },
};

/**
 * A wall across all three lanes with the pose cut out in each lane: strike the pose to go
 * through. `who` picks the look (topiary hedge, cardboard, laser scanner, blanket fort, TV hologram).
 */
export function makePoseWall(pose: Pose, who: MomentWho): THREE.Group {
  const look = WALL_LOOK[who] ?? WALL_LOOK.hedge!;
  const w = Math.round(ROAD * PX);
  const h = Math.round(WALL_H * PX);
  const t = canvas(`wall:${who}:${pose}`, w, h, (g) => {
    look.fill(g, w, h);
    // Cut the three holes, then outline them so the shape reads from far away.
    for (const lane of [-1, 0, 1]) {
      const cx = w / 2 + lane * LW * PX;
      const fh = (pose === 'crouch' ? 2.1 : 2.15) * PX;
      const fig = pose === 'up' ? fh * 0.88 : fh;
      // A bright rim round the hole, then the hole.
      g.save();
      g.strokeStyle = g.fillStyle = look.edge;
      drawFigure(g, pose, cx, h - 4, fig, 9);
      g.restore();
      g.save();
      g.globalCompositeOperation = 'destination-out';
      g.strokeStyle = g.fillStyle = '#000';
      drawFigure(g, pose, cx, h - 4, fig);
      g.restore();
    }
  });
  const mat = new THREE.MeshStandardMaterial({
    map: t,
    transparent: !!look.glow,
    alphaTest: look.glow ? 0.02 : 0.5,
    side: THREE.DoubleSide,
    roughness: 0.9,
    depthWrite: !look.glow,
    ...(look.glow ? { emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 1.2 } : {}),
  });
  const g = new THREE.Group();
  const depth = who === 'hedge' ? 0.5 : who === 'cardboard' ? 0.06 : 0.02;
  for (const z of depth > 0.03 ? [0, -depth] : [0]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(ROAD, WALL_H), mat);
    p.position.set(0, WALL_H / 2, z);
    p.castShadow = !look.glow;
    g.add(p);
  }
  if (who === 'hedge') g.add(box(ROAD, 0.25, depth, std('#3f7a2c', 0.95), 0, WALL_H, -depth / 2));
  if (who === 'laser') {
    // Emitter posts either side.
    for (const s of [-1, 1]) g.add(box(0.2, WALL_H + 0.3, 0.2, std('#30343a', 0.4, { metalness: 0.7 }), s * (ROAD / 2 + 0.1), (WALL_H + 0.3) / 2, 0));
  }
  if (who === 'blanket') {
    // Hung over a line between two chairs' worth of posts.
    for (const s of [-1, 1]) g.add(box(0.14, WALL_H + 0.4, 0.14, std('#8a5a2b', 0.7), s * (ROAD / 2 + 0.07), (WALL_H + 0.4) / 2, 0));
  }
  g.userData.wallMat = mat;
  return g;
}

/** The pose a gate asks for, as a small solid figure (pickups, HUD hints). */
export function poseIcon(pose: Pose | 'punch', color = '#ffffff'): THREE.Texture {
  return canvas(`icon:${pose}:${color}`, 256, 256, (g) => {
    g.fillStyle = g.strokeStyle = color;
    if (pose === 'punch') {
      g.font = 'bold 190px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('👊', 128, 140);
      return;
    }
    drawFigure(g, pose, 128, 240, pose === 'up' ? 170 : 200);
  });
}

// ---------------------------------------------------------------- floor is lava

let lavaTex: THREE.CanvasTexture | null = null;
/** Shared lava material (the world scrolls its texture). */
export function lavaMaterial(): THREE.MeshStandardMaterial {
  if (!lavaTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = '#c22a06';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 90; i++) {
      const r = 8 + Math.random() * 30;
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, '#ffe07a');
      grd.addColorStop(0.5, '#ff7a1a');
      grd.addColorStop(1, 'rgba(255,90,20,0)');
      g.fillStyle = grd;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    lavaTex = new THREE.CanvasTexture(c);
    lavaTex.colorSpace = THREE.SRGBColorSpace;
    lavaTex.wrapS = lavaTex.wrapT = THREE.RepeatWrapping;
  }
  return new THREE.MeshStandardMaterial({ map: lavaTex, emissive: '#ffffff', emissiveMap: lavaTex, emissiveIntensity: 1.1, roughness: 0.5 });
}

/** One lane of one lava step: glowing lava, or the safe lane (a rug runner with a glowing edge). */
export function makeLavaTile(len: number, safe: boolean, lavaMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  if (safe) {
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(LW - 0.2, len - 0.2), std('#3a6fb5', 0.95));
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.035, -len / 2);
    rug.receiveShadow = true;
    const rim = new THREE.Mesh(
      new THREE.PlaneGeometry(LW - 0.02, len),
      new THREE.MeshBasicMaterial({ color: '#7fe3ff', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    rim.rotation.x = -Math.PI / 2;
    rim.position.set(0, 0.03, -len / 2);
    g.add(rim, rug);
    g.userData.safe = rug;
  } else {
    const lava = new THREE.Mesh(new THREE.PlaneGeometry(LW + 0.05, len), lavaMat);
    lava.rotation.x = -Math.PI / 2;
    lava.position.set(0, 0.04, -len / 2);
    g.add(lava);
  }
  return g;
}

// ---------------------------------------------------------------- floor moves

const MOVE_TEXT: Record<string, string> = { L: '◀', R: '▶', J: '▲', C: '▼', P: 'PUNCH', U: 'ARMS UP', O: 'ARMS OUT', S: 'SHIELD' };

/** A floor tile across the road showing one move (dance). Lights up when you hit it. */
export function makeMoveTile(move: string): THREE.Group {
  const g = new THREE.Group();
  const t = canvas(`move:${move}`, 1024, 220, (c) => {
    c.fillStyle = 'rgba(20,16,40,0.85)';
    c.fillRect(0, 0, 1024, 220);
    c.strokeStyle = '#ff5ad1';
    c.lineWidth = 10;
    c.strokeRect(8, 8, 1008, 204);
    c.fillStyle = '#ffffff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const word = MOVE_TEXT[move] ?? move;
    c.font = `bold ${word.length > 2 ? 120 : 170}px system-ui, sans-serif`;
    if (['U', 'O', 'S'].includes(move)) {
      // A figure each side of the word.
      c.font = 'bold 110px system-ui, sans-serif';
      c.fillText(word, 512, 116);
      c.fillStyle = c.strokeStyle = '#ffffff';
      const p = ({ U: 'up', O: 'out', S: 'shield' } as const)[move as 'U' | 'O' | 'S'];
      drawFigure(c, p, 120, 205, 170);
      drawFigure(c, p, 904, 205, 170);
    } else c.fillText(word, 512, 120);
  });
  const mat = new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.6, transparent: true, depthWrite: false });
  const tile = new THREE.Mesh(new THREE.PlaneGeometry(ROAD, ROAD * (220 / 1024)), mat);
  tile.rotation.x = -Math.PI / 2;
  tile.position.set(0, 0.05, -0.7);
  g.add(tile);
  g.userData.tileMat = mat;
  return g;
}

// ---------------------------------------------------------------- pursuers

/** A ride-on lawn mower with a Grabber at the wheel, grass flying. Faces -z (your way). */
export function makeMower(): THREE.Group {
  const g = new THREE.Group();
  const red = std('#c8281e', 0.45, { metalness: 0.2 });
  const dark = std('#1d1f22', 0.7);
  g.add(box(1.5, 0.55, 2.2, red, 0, 0.55, 0));
  g.add(box(1.3, 0.35, 0.9, red, 0, 0.95, 0.75));
  g.add(box(0.7, 0.12, 0.6, dark, 0, 0.95, -0.25));
  g.add(box(0.12, 0.6, 0.12, dark, 0, 1.15, -0.55));
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 8, 16), dark);
  wheel.position.set(0, 1.45, -0.6);
  wheel.rotation.x = -0.6;
  g.add(wheel);
  const wheels: THREE.Mesh[] = [];
  for (const [x, z, r] of [[-0.78, -0.75, 0.3], [0.78, -0.75, 0.3], [-0.78, 0.75, 0.42], [0.78, 0.75, 0.42]] as const) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.28, 16), dark);
    w.rotation.z = Math.PI / 2;
    w.position.set(x, r, z);
    g.add(w);
    wheels.push(w);
  }
  const driver = makeGrabber();
  driver.scale.setScalar(0.85);
  driver.position.set(0, 0.75, 0.1);
  driver.rotation.y = Math.PI;
  g.add(driver);
  // Grass spray out of the side chute.
  const grass = new THREE.Group();
  const gm = std('#5d9c3a', 0.9);
  for (let i = 0; i < 14; i++) {
    const b = box(0.08, 0.08, 0.08, gm, 0, 0, 0, false);
    b.userData.seed = i;
    grass.add(b);
  }
  grass.position.set(0.9, 0.4, 0);
  g.add(grass);
  g.userData.wheels = wheels;
  g.userData.grass = grass;
  return g;
}

/** Mittens at full chase: the giant head and two paws that swat. */
export function makeCatChaser(): THREE.Group {
  const g = new THREE.Group();
  const cat = makeCat();
  cat.visible = true;
  // Just the head and paws (no cushion).
  cat.children.filter((c) => c instanceof THREE.Mesh && (c as THREE.Mesh).geometry instanceof THREE.BoxGeometry).forEach((c) => (c.visible = false));
  cat.scale.setScalar(0.42);
  cat.rotation.y = Math.PI;
  g.add(cat);
  g.userData.cat = cat;
  return g;
}

// ---------------------------------------------------------------- shield and punch

/** Obstacles for the moves (nets, darts, contracts, cardboard, cards, roofs, shelves). Null if not one of ours. */
export function makeMoveObstacle(kind: KindId, len: number): THREE.Object3D | null {
  const g = new THREE.Group();
  switch (kind) {
    case 'net': {
      // A weighted Grabber net, spinning flat at you, chest high.
      const web = new THREE.Group();
      const mat = std('#c8f0d0', 0.6, { emissive: '#5fdc8a', emissiveIntensity: 0.4 });
      for (let i = 0; i < 4; i++) {
        const strand = box(1.9, 0.04, 0.04, mat, 0, 0, 0, false);
        strand.rotation.z = (i * Math.PI) / 4;
        web.add(strand);
      }
      for (const r of [0.35, 0.65, 0.92]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 6, 24), mat);
        web.add(ring);
      }
      for (let i = 0; i < 4; i++) {
        const w = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), std('#666', 0.4, { metalness: 0.8 }));
        w.position.set(Math.cos((i * Math.PI) / 2 + 0.4) * 0.95, Math.sin((i * Math.PI) / 2 + 0.4) * 0.95, 0);
        web.add(w);
      }
      web.position.set(0, 1.35, -0.2);
      g.add(web);
      g.userData.spin = web;
      return g;
    }
    case 'dart': {
      // A foam dart the size of you (you're 1/30 scale), orange tip first.
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.6, 16), std('#2f8fd8', 0.7));
      body.rotation.x = Math.PI / 2;
      body.position.set(0, 1.35, -0.9);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), std('#ff8a1a', 0.7));
      tip.rotation.x = Math.PI / 2;
      tip.position.set(0, 1.35, -0.1);
      g.add(body, tip);
      for (let i = 0; i < 3; i++) {
        const fin = box(0.04, 0.4, 0.4, std('#2f8fd8', 0.7), 0, 0, 0, false);
        fin.position.set(0, 1.35, -1.6);
        fin.rotation.z = (i * Math.PI * 2) / 3;
        g.add(fin);
      }
      return g;
    }
    case 'contract': {
      // A stack of fluttering contracts thrown at you: SIGN HERE.
      const sheet = std('#fbfaf3', 0.8, { side: THREE.DoubleSide });
      const fl = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.2), sheet);
        p.position.set((i - 1) * 0.25, 1.35 + (i % 2) * 0.12, -i * 0.05);
        p.rotation.z = (i - 1) * 0.25;
        fl.add(p);
      }
      const x = box(0.5, 0.06, 0.01, std('#c0392b', 0.6), 0, 1.0, 0.03, false);
      fl.add(x);
      g.add(fl);
      g.userData.spin = fl;
      return g;
    }
    case 'decoy': {
      // A cardboard cut-out of a Grabber on a stand: "I AM A REAL HUMAN". Punch it flat.
      const t = canvas('decoy', 256, 512, (c) => {
        c.fillStyle = '#c49a64';
        c.fillRect(0, 0, 256, 512);
        c.fillStyle = '#7fd38f';
        c.beginPath();
        c.ellipse(128, 120, 70, 85, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#111';
        c.beginPath();
        c.ellipse(100, 115, 18, 26, 0, 0, Math.PI * 2);
        c.ellipse(156, 115, 18, 26, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#2f3f6a';
        c.fillRect(48, 210, 160, 220);
        c.fillStyle = '#fff';
        c.fillRect(78, 250, 100, 46);
        c.fillStyle = '#c0392b';
        c.font = 'bold 22px system-ui, sans-serif';
        c.textAlign = 'center';
        c.fillText('HELLO I AM', 128, 268);
        c.fillText('HUMAN', 128, 290);
        c.fillStyle = '#3a2a1a';
        c.fillRect(80, 430, 30, 82);
        c.fillRect(146, 430, 30, 82);
      });
      const board = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.1), std('#fff', 0.9, { map: t, side: THREE.DoubleSide }));
      board.position.set(0, 1.05, 0);
      board.castShadow = true;
      g.add(board, box(0.5, 0.06, 0.4, std('#8a6a44', 0.9), 0, 0.03, -0.2));
      return g;
    }
    case 'cardwall': {
      // A house of cards, man-high at this scale.
      const back = std('#b8282e', 0.6);
      const face = canvas('card', 128, 180, (c) => {
        c.fillStyle = '#fbfaf3';
        c.fillRect(0, 0, 128, 180);
        c.fillStyle = '#b8282e';
        c.font = 'bold 70px serif';
        c.textAlign = 'center';
        c.fillText('♥', 64, 115);
      });
      const fm = std('#fff', 0.7, { map: face });
      const card = (x: number, y: number, tilt: number) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.9, 0.02), [back, back, back, back, fm, back]);
        m.position.set(x, y, -0.3);
        m.rotation.z = tilt;
        m.castShadow = true;
        g.add(m);
      };
      for (const x of [-0.6, 0, 0.6]) {
        card(x - 0.16, 0.44, 0.35);
        card(x + 0.16, 0.44, -0.35);
      }
      for (const x of [-0.3, 0.3]) {
        card(x - 0.16, 1.3, 0.35);
        card(x + 0.16, 1.3, -0.35);
      }
      card(-0.16, 2.0, 0.35);
      card(0.16, 2.0, -0.35);
      return g;
    }
    case 'roofTop': {
      // A flat house roof one lane wide (three side by side make the whole roof): tar, parapet, skylight.
      const tar = std('#4a4d52', 0.95);
      const wall = std('#c9b79a', 0.9);
      g.add(box(LW + 0.02, 5.8, len, wall, 0, 2.9, -len / 2));
      g.add(box(LW + 0.04, 0.05, len, tar, 0, 5.82, -len / 2, false));
      // Front face windows.
      for (const y of [1.4, 3.8]) g.add(box(1.0, 1.1, 0.06, std('#9fc3e0', 0.15, { metalness: 0.4 }), 0, y, 0.03, false));
      return g;
    }
    case 'shelfTop': {
      // A bookshelf top, one lane of it: the side of the shelf, rows of spines below.
      const wood = std('#8a5a2b', 0.7);
      g.add(box(LW + 0.02, 0.25, len, wood, 0, 5.8 - 0.125, -len / 2));
      g.add(box(LW + 0.02, 5.55, 0.3, wood, 0, 5.55 / 2, -0.15));
      const spines = ['#b8282e', '#2f6fb0', '#e8b83a', '#3a8a5a', '#6b3a8a', '#d8d2c4'];
      for (const y of [0.25, 2.1, 3.95]) for (let i = 0; i < 6; i++) g.add(box(0.3, 1.5, 0.05, std(spines[(i + y * 3) % 6 | 0], 0.8), -0.85 + i * 0.34, y + 0.75, 0.03, false));
      for (const y of [0, 1.85, 3.7]) g.add(box(LW + 0.02, 0.2, 0.32, wood, 0, y + 0.1, -0.15, false));
      return g;
    }
    case 'chimney': {
      const brick = std('#9a4a32', 0.9);
      g.add(box(1.1, 1.7, len, brick, 0, 0.85, -len / 2), box(1.25, 0.15, len + 0.15, std('#6a3020', 0.9), 0, 1.72, -len / 2));
      return g;
    }
  }
  return null;
}

/** Boxing gloves: worn (one per hand) or as a pickup. */
export function makeGloves(pickup = false): THREE.Group {
  const g = new THREE.Group();
  const red = std('#d0262d', 0.35);
  for (const s of pickup ? [0] : [-1, 1]) {
    const glove = new THREE.Group();
    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), red);
    fist.scale.set(1, 0.9, 1.2);
    const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), red);
    thumb.position.set(-s * 0.1 || 0.1, 0.04, -0.06);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.14, 12), std('#f4f4f0', 0.5));
    cuff.position.y = -0.16;
    glove.add(fist, thumb, cuff);
    glove.position.set(s * 0.26, pickup ? 0 : 1.05, pickup ? 0 : -0.22);
    glove.name = s < 0 ? 'gloveL' : 'gloveR';
    g.add(glove);
  }
  if (pickup) g.scale.setScalar(2);
  return g;
}

/** A floating badge over a copy-the-move pickup: the move to copy. */
export function makeMimicBadge(need: Pose | 'punch'): THREE.Sprite {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: poseIcon(need, '#7ff3ff'), depthWrite: false, transparent: true }));
  s.scale.set(1.1, 1.1, 1);
  s.position.y = 1.1;
  return s;
}

/** The Smart TV's autoplay beam: charges, then fires down your lane. */
export function makeTvBeam(): THREE.Group {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 1, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: '#9ff4ff', transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  core.rotation.x = Math.PI / 2;
  const halo = new THREE.Mesh(
    new THREE.CylinderGeometry(0.9, 0.9, 1, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: '#3cc8ff', transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  halo.rotation.x = Math.PI / 2;
  g.add(core, halo);
  g.userData.core = core;
  g.userData.halo = halo;
  g.visible = false;
  return g;
}

