import * as THREE from 'three';

/**
 * Placeholder art built from primitives and generated textures, following the
 * theme board: real light and materials, plain runners, coins and bottle caps
 * with rims and emblems. Swap for CC0 models later; the game only needs the
 * builders below.
 */

// ---------- canvas textures ----------

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

function noise(g: CanvasRenderingContext2D, w: number, h: number, n: number, colors: string[], size = 2) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[(Math.random() * colors.length) | 0];
    g.fillRect(Math.random() * w, Math.random() * h, size, size);
  }
}

export const tex = {
  asphalt: () =>
    canvasTex(256, 256, (g) => {
      g.fillStyle = '#3b3f45';
      g.fillRect(0, 0, 256, 256);
      noise(g, 256, 256, 5000, ['#34383d', '#454a50', '#2e3135', '#50555b']);
    }, [2, 40]),
  sidewalk: () =>
    canvasTex(128, 128, (g) => {
      g.fillStyle = '#c9c4b8';
      g.fillRect(0, 0, 128, 128);
      noise(g, 128, 128, 1500, ['#bdb8ac', '#d3cec2']);
      g.strokeStyle = '#a9a498';
      g.lineWidth = 2;
      g.strokeRect(1, 1, 126, 126);
    }, [1, 200]),
  grass: () =>
    canvasTex(256, 256, (g) => {
      g.fillStyle = '#5d8f3e';
      g.fillRect(0, 0, 256, 256);
      noise(g, 256, 256, 7000, ['#527f36', '#6a9c48', '#4a7330', '#78a852'], 2);
    }, [30, 300]),
  floorboards: () =>
    canvasTex(512, 512, (g) => {
      const cols = ['#9a6334', '#a86d3a', '#8f5a2e', '#b07642'];
      for (let i = 0; i < 4; i++) {
        g.fillStyle = cols[i];
        g.fillRect(i * 128, 0, 128, 512);
        g.strokeStyle = 'rgba(60,30,10,0.25)';
        for (let k = 0; k < 30; k++) {
          g.beginPath();
          const x = i * 128 + Math.random() * 128;
          g.moveTo(x, 0);
          g.bezierCurveTo(x + 6, 170, x - 6, 340, x + 3, 512);
          g.lineWidth = Math.random() * 1.5;
          g.stroke();
        }
        g.fillStyle = '#4a2a12';
        g.fillRect(i * 128, 0, 3, 512);
        g.fillRect(i * 128, (i * 197) % 512, 128, 3);
      }
    }, [3, 40]),
  rug: () =>
    canvasTex(512, 64, (g) => {
      // Three lane bands with cream borders: the rug stripes are the lanes.
      g.fillStyle = '#efe2c4';
      g.fillRect(0, 0, 512, 64);
      const bands = ['#2f6f8f', '#b8553a', '#2f6f8f'];
      for (let i = 0; i < 3; i++) {
        g.fillStyle = bands[i];
        g.fillRect(20 + i * 160, 0, 152, 64);
        g.fillStyle = 'rgba(255,255,255,0.12)';
        for (let y = 0; y < 64; y += 8) g.fillRect(20 + i * 160, y, 152, 3);
      }
      g.fillStyle = '#d9a441';
      g.fillRect(0, 0, 10, 64);
      g.fillRect(502, 0, 10, 64);
    }, [1, 60]),
  wallpaper: () =>
    canvasTex(128, 128, (g) => {
      g.fillStyle = '#d9cdb0';
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#cdbf9e';
      for (let x = 0; x < 128; x += 32) g.fillRect(x, 0, 12, 128);
    }, [40, 3]),
  siding: (color: string) =>
    canvasTex(64, 64, (g) => {
      g.fillStyle = color;
      g.fillRect(0, 0, 64, 64);
      g.fillStyle = 'rgba(0,0,0,0.10)';
      for (let y = 0; y < 64; y += 8) g.fillRect(0, y, 64, 2);
    }, [3, 2]),
  sky: (top: string, bottom: string) =>
    canvasTex(4, 256, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, top);
      gr.addColorStop(1, bottom);
      g.fillStyle = gr;
      g.fillRect(0, 0, 4, 256);
    }),
  sign: (lines: string[], bg: string, fg: string, w = 512, h = 384, x = false) =>
    canvasTex(w, h, (g) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.fillStyle = fg;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const size = Math.floor(h / (lines.length + 1.2));
      lines.forEach((l, i) => {
        g.font = `800 ${i === 0 ? size : size * 0.7}px "Segoe UI", system-ui, sans-serif`;
        g.fillText(l, w / 2, (h / (lines.length + 1)) * (i + 1), w * 0.9);
      });
      if (x) {
        // The fake X: big and obvious.
        g.fillStyle = 'rgba(0,0,0,0.35)';
        g.beginPath();
        g.arc(w - 44, 44, 30, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#fff';
        g.lineWidth = 7;
        g.beginPath();
        g.moveTo(w - 58, 30);
        g.lineTo(w - 30, 58);
        g.moveTo(w - 30, 30);
        g.lineTo(w - 58, 58);
        g.stroke();
      }
    }),
};

// ---------- coins & caps ----------

function emblemTex(base: string, ring: string, draw: (g: CanvasRenderingContext2D) => void) {
  return canvasTex(256, 256, (g) => {
    const gr = g.createRadialGradient(110, 100, 10, 128, 128, 128);
    gr.addColorStop(0, ring);
    gr.addColorStop(1, base);
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(0,0,0,0.28)';
    g.lineWidth = 10;
    g.beginPath();
    g.arc(128, 128, 104, 0, Math.PI * 2);
    g.stroke();
    draw(g);
  });
}

let coinParts: { geo: THREE.BufferGeometry; rim: THREE.BufferGeometry; mats: THREE.Material[]; rimMat: THREE.Material } | null = null;

/** Gold coin with a raised rim and a little house emblem. Faces +z. */
export function makeCoin(): THREE.Object3D {
  if (!coinParts) {
    const face = emblemTex('#c8921c', '#ffe38a', (g) => {
      g.fillStyle = 'rgba(110,70,0,0.75)';
      g.beginPath();
      g.moveTo(128, 58);
      g.lineTo(196, 120);
      g.lineTo(176, 120);
      g.lineTo(176, 190);
      g.lineTo(80, 190);
      g.lineTo(80, 120);
      g.lineTo(60, 120);
      g.closePath();
      g.fill();
      g.fillStyle = '#ffe38a';
      g.fillRect(114, 146, 28, 44);
    });
    const gold = new THREE.MeshStandardMaterial({ color: '#e8b530', metalness: 0.9, roughness: 0.28 });
    // The emblem is stamped: the same picture drives a bump map, so the house stands in relief.
    const faceMat = new THREE.MeshStandardMaterial({ map: face, bumpMap: face, bumpScale: 3, metalness: 0.8, roughness: 0.28 });
    const geo = new THREE.CylinderGeometry(0.32, 0.32, 0.07, 32);
    geo.rotateX(Math.PI / 2);
    const rim = new THREE.TorusGeometry(0.32, 0.035, 8, 32);
    coinParts = { geo, rim, mats: [gold, faceMat, faceMat], rimMat: gold };
  }
  const g = new THREE.Group();
  const m = new THREE.Mesh(coinParts.geo, coinParts.mats);
  m.castShadow = true;
  g.add(m, new THREE.Mesh(coinParts.rim, coinParts.rimMat));
  return g;
}

let capParts: { geo: THREE.BufferGeometry; mats: THREE.Material[] } | null = null;

/** Bottle cap (the indoor coin, real size ×30): crimped skirt, painted top with a star. Faces +z. */
export function makeCap(): THREE.Object3D {
  if (!capParts) {
    const top = emblemTex('#b3221f', '#ff6a52', (g) => {
      g.fillStyle = '#fff4dc';
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 26 : 62;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        g.lineTo(128 + r * Math.cos(a), 128 + r * Math.sin(a));
      }
      g.closePath();
      g.fill();
    });
    const geo = new THREE.CylinderGeometry(0.4, 0.43, 0.16, 42, 1, false);
    // Crimp the skirt: push every other rim vertex out.
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      if (r > 0.38) {
        const a = Math.atan2(z, x);
        const k = 1 + 0.06 * Math.max(0, Math.cos(a * 21));
        pos.setX(i, x * k);
        pos.setZ(i, z * k);
      }
    }
    geo.computeVertexNormals();
    geo.rotateX(Math.PI / 2);
    const side = new THREE.MeshStandardMaterial({ color: '#c9c2b4', metalness: 0.85, roughness: 0.35 });
    const face = new THREE.MeshStandardMaterial({ map: top, bumpMap: top, bumpScale: 2, metalness: 0.45, roughness: 0.35 });
    capParts = { geo, mats: [side, face, side] };
  }
  const m = new THREE.Mesh(capParts.geo, capParts.mats);
  m.castShadow = true;
  const g = new THREE.Group();
  g.add(m);
  return g;
}

// ---------- runners ----------

export type RunnerLook = 'man' | 'woman';

export interface Runner {
  root: THREE.Group;
  body: THREE.Group;
  /** Footfalls so far (grounded, running strides); the game plays a step on each. */
  readonly strides: number;
  /** The two hands (gloves go on these). */
  readonly hands: THREE.Object3D[];
  /** Advance the run cycle and pose. */
  animate(
    dt: number,
    s: {
      speed: number;
      grounded: boolean;
      crouching: boolean;
      vy: number;
      grinding?: boolean;
      stumble?: number;
      /** Arm pose held: up, out to the sides, or the forearm shield. */
      arms?: 'up' | 'out' | 'shield' | null;
      /** Seconds since the last punch. */
      punch?: number;
      gliding?: boolean;
    },
  ): void;
}

function capsule(r: number, len: number, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 12), mat);
  m.castShadow = true;
  return m;
}

/** A limb hanging down from a pivot. */
function limb(r: number, len: number, mat: THREE.Material): { pivot: THREE.Group; mesh: THREE.Mesh } {
  const pivot = new THREE.Group();
  const mesh = capsule(r, len, mat);
  mesh.position.y = -len / 2;
  pivot.add(mesh);
  return { pivot, mesh };
}

const SKIN = { man: '#c68a62', woman: '#e2b08c' } as const;

export function makeRunner(look: RunnerLook): Runner {
  const std = (color: string, roughness = 0.8, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  const skin = std(SKIN[look], 0.6);
  const top = std(look === 'man' ? '#2f6fb0' : '#e8664f', 0.85);
  const bottoms = std(look === 'man' ? '#1c1d22' : '#2a2c38', 0.7);
  const shoe = std('#f4f4f2', 0.5);
  const sole = std(look === 'man' ? '#f07c1e' : '#1fa79a', 0.6);
  const hair = std(look === 'man' ? '#2b1d14' : '#5a3a22', 0.7);

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const hips = new THREE.Group();
  hips.position.y = 0.95;
  body.add(hips);

  // Torso.
  const torso = capsule(0.17, 0.34, top);
  torso.scale.set(1, 1, 0.72);
  torso.position.y = 0.32;
  hips.add(torso);
  const pelvis = capsule(0.15, 0.06, bottoms);
  pelvis.scale.set(1.05, 1, 0.75);
  pelvis.position.y = 0.02;
  hips.add(pelvis);

  // Head.
  const neck = capsule(0.05, 0.06, skin);
  neck.position.y = 0.6;
  hips.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 16), skin);
  head.scale.set(0.92, 1.05, 1);
  head.position.y = 0.74;
  head.castShadow = true;
  hips.add(head);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hair);
  cap.position.y = 0.755;
  cap.rotation.x = 0.25;
  hips.add(cap);
  if (look === 'woman') {
    const tail = capsule(0.045, 0.2, hair);
    tail.position.set(0, 0.7, 0.14);
    tail.rotation.x = 0.5;
    hips.add(tail);
  }

  // Legs.
  const legs = [-1, 1].map((side) => {
    const thigh = limb(0.075, 0.34, look === 'woman' ? bottoms : skin);
    thigh.pivot.position.set(side * 0.09, -0.02, 0);
    hips.add(thigh.pivot);
    if (look === 'man') {
      const shorts = capsule(0.085, 0.16, bottoms);
      shorts.position.y = -0.1;
      thigh.pivot.add(shorts);
    }
    const shin = limb(0.06, 0.36, look === 'woman' ? bottoms : skin);
    shin.pivot.position.y = -0.43;
    thigh.pivot.add(shin.pivot);
    const foot = new THREE.Group();
    foot.position.y = -0.44;
    shin.pivot.add(foot);
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.26), shoe);
    s.position.set(0, 0.0, -0.06);
    s.castShadow = true;
    const so = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.03, 0.27), sole);
    so.position.set(0, -0.05, -0.06);
    foot.add(s, so);
    return { thigh: thigh.pivot, shin: shin.pivot };
  });

  // Arms.
  const arms = [-1, 1].map((side) => {
    const upper = limb(0.05, 0.24, skin);
    upper.pivot.position.set(side * 0.22, 0.5, 0);
    hips.add(upper.pivot);
    if (look === 'man') {
      const sleeve = capsule(0.062, 0.08, top);
      sleeve.position.y = -0.05;
      upper.pivot.add(sleeve);
    }
    const fore = limb(0.042, 0.22, skin);
    fore.pivot.position.y = -0.3;
    upper.pivot.add(fore.pivot);
    if (look === 'man' && side < 0) {
      const watch = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.014, 6, 12), std('#111', 0.4));
      watch.rotation.x = Math.PI / 2;
      watch.position.y = -0.22;
      fore.pivot.add(watch);
    }
    const hand = new THREE.Group();
    hand.position.y = -0.27;
    fore.pivot.add(hand);
    return { upper: upper.pivot, fore: fore.pivot, side, hand };
  });

  // The runner runs toward -z; rotate so its face points that way.
  body.rotation.y = 0;
  let phase = 0;
  let slide = 0;
  let strides = 0;
  let punches = 0;
  let lastPunch = 99;
  /** 0..1 blend from the run cycle into a held arm pose. */
  let armK = 0;
  let glideK = 0;
  let pose: 'up' | 'out' | 'shield' = 'up';

  return {
    root,
    body,
    hands: arms.map((a) => a.hand),
    get strides() {
      return strides;
    },
    animate(dt, s) {
      const before = Math.floor(phase / Math.PI);
      phase += dt * (4 + s.speed * 0.55);
      if (s.speed > 0 && s.grounded && !s.crouching && !s.grinding && Math.floor(phase / Math.PI) !== before) strides++;
      const target = s.crouching ? 1 : 0;
      slide += (target - slide) * Math.min(1, dt * 18);
      const air = !s.grounded;
      const sw = Math.sin(phase);
      legs.forEach((l, i) => {
        const p = i ? sw : -sw;
        const q = Math.cos(phase + (i ? 0 : Math.PI));
        // Rotation +x swings a hanging limb forward (toward -z).
        const stride = 0.7 + Math.min(0.35, s.speed * 0.012);
        let thigh = p * stride;
        let knee = -(0.25 + (0.9 + stride * 0.4) * Math.max(0, q));
        if (air) {
          thigh = i ? 1.0 : 0.3;
          knee = i ? -1.5 : -0.9;
        }
        // Slide: lead leg out straight, back leg tucked.
        thigh = thigh * (1 - slide) + (i ? 0.95 : 0.35) * slide;
        knee = knee * (1 - slide) + (i ? -0.1 : -1.6) * slide;
        l.thigh.rotation.x = thigh;
        l.shin.rotation.x = knee;
      });
      arms.forEach((a, i) => {
        const p = i ? -sw : sw;
        a.upper.rotation.x = air ? 2.5 : p * 0.8 * (1 - slide) + 0.4 * slide;
        a.upper.rotation.z = air ? a.side * -0.35 : a.side * 0.08;
        a.fore.rotation.x = air ? 0.3 : 1.35;
      });
      if (s.grinding) {
        // Side-on balance stance on a rail: knees soft, arms out.
        legs.forEach((l, i) => {
          l.thigh.rotation.x = i ? 0.35 : -0.25;
          l.shin.rotation.x = -0.55;
        });
        arms.forEach((a) => {
          a.upper.rotation.x = 0.2;
          a.upper.rotation.z = a.side * (1.25 + Math.sin(phase * 0.7) * 0.15);
          a.fore.rotation.x = 0.2;
        });
        body.rotation.y = 0.8;
        hips.rotation.x = -0.1;
        hips.position.y = 0.85;
        return;
      }
      body.rotation.y = 0;
      if (s.stumble && s.stumble > 0) {
        // A stumble: pitched forward, arms windmilling, a skipped step.
        const k = Math.min(1, s.stumble * 1.6);
        hips.rotation.x = -0.65 * k;
        hips.position.y = 0.95 - 0.12 * k;
        arms.forEach((a, i) => {
          a.upper.rotation.x = 2.0 + Math.sin(phase * 2.4 + i * 2) * 0.9;
          a.upper.rotation.z = a.side * -0.6;
          a.fore.rotation.x = 0.4;
        });
        legs.forEach((l, i) => {
          l.thigh.rotation.x = (i ? 0.9 : -0.5) * k;
          l.shin.rotation.x = -1.1 * k;
        });
        return;
      }
      // Lean into the run; bounce; lie back for the slide.
      hips.rotation.x = -(0.08 + Math.min(0.12, s.speed * 0.005)) * (1 - slide) + 0.85 * slide;
      hips.position.y = 0.95 + (air ? 0 : Math.abs(Math.cos(phase)) * 0.05) - slide * 0.58;

      // Held arm poses blend over the run cycle (the legs keep running).
      if (s.arms) pose = s.arms;
      armK += ((s.arms ? 1 : 0) - armK) * Math.min(1, dt * 16);
      glideK += ((s.gliding ? 1 : 0) - glideK) * Math.min(1, dt * 6);
      if (armK > 0.01) {
        arms.forEach((a) => {
          let ux = 0;
          let uz = 0;
          let fx = 0;
          if (pose === 'up') {
            ux = 3.0;
            uz = a.side * -0.3;
            fx = 0.15;
          } else if (pose === 'out') {
            ux = 0.15;
            uz = a.side * 1.5;
            fx = 0.05;
          } else {
            // Forearms up together in front of the face.
            ux = 1.35;
            uz = a.side * -0.55;
            fx = 1.75;
          }
          a.upper.rotation.x += (ux - a.upper.rotation.x) * armK;
          a.upper.rotation.z += (uz - a.upper.rotation.z) * armK;
          a.fore.rotation.x += (fx - a.fore.rotation.x) * armK;
        });
      }
      // Gliding: pitch forward, legs trailing, like a flying squirrel.
      if (glideK > 0.01) {
        hips.rotation.x += (-0.9 - hips.rotation.x) * glideK;
        legs.forEach((l, i) => {
          l.thigh.rotation.x += ((i ? -0.25 : -0.45) - l.thigh.rotation.x) * glideK;
          l.shin.rotation.x += (-0.35 - l.shin.rotation.x) * glideK;
        });
      }
      // A punch: alternate fists, a quick jab straight ahead.
      const p = s.punch ?? 99;
      if (p < lastPunch) punches++;
      lastPunch = p;
      if (p < 0.28) {
        const k = Math.sin((p / 0.28) * Math.PI);
        const a = arms[punches % 2];
        a.upper.rotation.x = 0.6 + k * 1.0;
        a.upper.rotation.z = a.side * -0.15;
        a.fore.rotation.x = 1.4 - k * 1.3;
        hips.rotation.y = -a.side * k * 0.35;
      } else hips.rotation.y = 0;
    },
  };
}

/** A stand-in archetype (door salesman): same body, suit colors, holding a clipboard. */
export function makeSalesman(): THREE.Object3D {
  const g = new THREE.Group();
  const std = (color: string, roughness = 0.7) => new THREE.MeshStandardMaterial({ color, roughness });
  const suit = std('#5b5f69');
  const skin = std('#d7a07a', 0.6);
  const legs = capsule(0.13, 0.7, suit);
  legs.scale.set(1.4, 1, 0.8);
  legs.position.y = 0.5;
  const torso = capsule(0.24, 0.45, suit);
  torso.scale.set(1, 1, 0.7);
  torso.position.y = 1.3;
  const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.4, 0.02), std('#f2f2f2'));
  shirt.position.set(0, 1.45, 0.17);
  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.02), std('#c0392b'));
  tie.position.set(0, 1.42, 0.185);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 14), skin);
  head.position.y = 1.92;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.155, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), std('#1a1a1a', 0.3));
  hair.position.y = 1.94;
  const arm = capsule(0.06, 0.4, suit);
  arm.position.set(0.3, 1.45, 0.2);
  arm.rotation.x = -1.2;
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.03), std('#8a5a2b'));
  board.position.set(0.25, 1.5, 0.5);
  board.rotation.x = -0.3;
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.42), std('#fafafa'));
  paper.position.set(0.25, 1.5, 0.52);
  paper.rotation.x = -0.3;
  for (const m of [legs, torso, head, arm, board]) m.castShadow = true;
  g.add(legs, torso, shirt, tie, head, hair, arm, board, paper);
  return g;
}
