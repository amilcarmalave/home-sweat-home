import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { makeCap, makeCoin, makeRunner, tex, type Runner, type RunnerLook } from './art';
import { BillsBoss, FridgeBoss, JumboBoss, SalesmanBoss, TvBoss } from './boss';
import type { PlacedCoin, PlacedObstacle, Track } from './content';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { makeAgencyVan, makeMothership, makePowerGear, makePowerPickup, makeRevealHead } from './props';
import { hasModel, model, pick, play } from './assets';
import { makeChoiceSign, makeFrontDoor } from './props';
import { lavaMaterial, makeCatChaser, makeGloves, makeLavaTile, makeMower, makeMoveTile, makePoseWall, makeTvBeam } from './moveProps';
import { box, makeBillsBoss, makeCar, makeDog, makeFridgeBoss, makeGolfCart, makeLateFee, makeObstacle, makePerson, makePetDoor, makeRoboVac, makeSpecial, makeTvOnStand, std, TvScreen } from './props';
import { transitionBetween } from './session';
import { TUNE, type RunnerSim } from './sim';

const LW = TUNE.laneW;
const VIEW_AHEAD = 140;
const VIEW_BEHIND = 12;

// ---------- environments ----------

interface Env {
  group: THREE.Group;
  background: THREE.Texture;
  fog: THREE.Fog;
  update?(d: number, t: number, dt: number): void;
}

const HOUSE_COLORS = ['#c9d6df', '#e8d8b8', '#b9cfb0', '#e6c3b3', '#d8d0e6', '#f0e6c8'];

/** A bystander: an animated Kenney character if loaded, else a hand-built one. */
const CHARS = ['character-male-a', 'character-male-b', 'character-male-c', 'character-male-d', 'character-male-e', 'character-female-a', 'character-female-b', 'character-female-c', 'character-female-d', 'character-female-e', 'character-worker'];
function person(k: number, fallback: THREE.Object3D[]): THREE.Object3D {
  const m = model(`characters/${pick(CHARS, k * 3)}`, { h: 1.75, anchor: 'center' });
  if (m) {
    // A wrapper so the walker code can turn it; the model inside faces +z.
    const g = new THREE.Group();
    g.add(m);
    g.userData.walker = m;
    return g;
  }
  const p = fallback[(k * 3) % fallback.length].clone();
  p.userData.legs = [p.children[0], p.children[2]];
  return p;
}

function residentialEnv(track: Track, dusk = false): Env {
  const g = new THREE.Group();
  const L = track.length + 260;
  const road = new THREE.Mesh(new THREE.PlaneGeometry(8.2, L), std('#fff', 0.92, { map: tex.asphalt(), envMapIntensity: 0.25 }));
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

  // Houses (merged templates), hedges, trees, lamps, driveways with parked cars, bystanders.
  const hedgeMat = std('#3f6e2c', 0.95);
  const trunkMat = std('#6b4a32', 0.9);
  const leafMat = [std('#4f8a3a', 0.9), std('#6b9a3e', 0.9), std('#3d7a3a', 0.9)];
  const lampMat = std('#2b2f33', 0.5, { metalness: 0.6 });
  const fenceMat = std('#f5f5f0', 0.7);
  const concrete = std('#c9c4b8', 0.95);
  const templates = HOUSE_COLORS.flatMap((c, i) => [houseTemplate(c, i, false, dusk), houseTemplate(c, i + 3, true, dusk)]);
  const crownGeo = new THREE.IcosahedronGeometry(2.1, 2);
  const people = bystanderTemplates();
  const walkers: { obj: THREE.Object3D; dir: number; speed: number; phase: number }[] = [];
  let k = 0;
  for (let z = -30; z < L - 80; z += 17) {
    for (const side of [-1, 1]) {
      k++;
      const x = side * (17.5 + ((k * 7) % 3));
      const kenney = hasModel('suburban/building-type-a')
        ? model(`suburban/building-type-${'abcdefghijklmnopqrstu'[(k * 7) % 21]}`, { len: 12, anchor: 'center', rotateY: side > 0 ? -Math.PI / 2 : Math.PI / 2 })
        : null;
      if (kenney) {
        // Kenney houses face +z; turned to face the road, set back behind the front yard.
        kenney.position.set(x, 0, -z);
        g.add(kenney);
      } else {
        const house = templates[(k * 5) % templates.length].clone();
        house.position.set(x, 0, -z);
        // Templates face +x; turn the right-hand houses to face the road.
        house.rotation.y = side > 0 ? Math.PI : 0;
        g.add(house);
      }
      // Hedge or picket fence along the sidewalk; a driveway with a parked car every third lot.
      if (k % 3 === 0) {
        const drive = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 3.4), concrete);
        drive.rotation.x = -Math.PI / 2;
        drive.position.set(side * 10.3, 0.02, -z - 6);
        drive.receiveShadow = true;
        g.add(drive);
        const car = model(`cars/${pick(['sedan', 'suv', 'hatchback-sports', 'van'], k)}`, { len: 4.4, anchor: 'center', rotateY: 0 }) ?? makeCar(4.2);
        car.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        car.position.set(side * 9.4, 0, -z - 6);
        g.add(car);
      } else if (k % 3 === 1) g.add(box(1.1, 1.1, 12, hedgeMat, side * 7.8, 0.55, -z));
      else for (let p = -5; p <= 5; p += 0.6) g.add(box(0.1, 0.9, 0.1, fenceMat, side * 7.6, 0.45, -z + p, false));
      // Tree: trunk and a two-part crown.
      const tree = k % 2 ? model(k % 4 === 1 ? 'suburban/tree-large' : 'suburban/tree-small', { h: k % 4 === 1 ? 7.5 : 5.5, anchor: 'center' }) : null;
      if (tree) {
        tree.position.set(side * 9.5, 0, -z - 9);
        tree.rotation.y = k;
        g.add(tree);
      } else if (k % 2) {
        const tz = -z - 9;
        g.add(box(0.35, 2.8, 0.35, trunkMat, side * 9.5, 1.4, tz));
        const crowns: [number, number][] = [
          [3.9, 1],
          [5.0, 0.7],
        ];
        for (const [dy, sc] of crowns) {
          const crown = new THREE.Mesh(crownGeo, leafMat[(k + Math.round(dy)) % 3]);
          crown.position.set(side * 9.5 + (dy > 4 ? 0.4 : 0), dy, tz);
          crown.scale.setScalar(sc);
          crown.castShadow = true;
          g.add(crown);
        }
      }
      // Street lamp.
      if (k % 4 === 0) {
        g.add(box(0.14, 5, 0.14, lampMat, side * 4.6, 2.5, -z + 4));
        g.add(box(1.0, 0.12, 0.25, lampMat, side * 4.15, 5, -z + 4));
        g.add(box(0.4, 0.08, 0.2, std('#fff6d8', 0.3, { emissive: '#ffe2a0', emissiveIntensity: dusk ? 3 : 0.5 }), side * 3.8, 4.92, -z + 4, false));
      }
      // Mailbox.
      if (k % 3 === 1) {
        g.add(box(0.1, 1.0, 0.1, trunkMat, side * 7.0, 0.5, -z + 3, false));
        g.add(box(0.35, 0.3, 0.55, std('#2b3a55', 0.4, { metalness: 0.5 }), side * 7.0, 1.1, -z + 3));
      }
      // Bystanders on the sidewalk: some stroll, some stand and watch you go by.
      if (k % 2 === 0 || k % 5 === 1) {
        const p = person(k, people);
        const walk = k % 3 !== 0;
        p.position.set(side * (5.1 + ((k * 11) % 10) / 10), 0.12, -z - ((k * 13) % 15));
        p.rotation.y = walk ? (k % 2 ? 0 : Math.PI) : side > 0 ? -Math.PI / 2 : Math.PI / 2;
        p.userData.dynamic = true;
        g.add(p);
        walkers.push({ obj: p, dir: walk ? (k % 2 ? 1 : -1) : 0, speed: 1 + (k % 4) * 0.25, phase: k });
      }
    }
  }
  batchStatic(g);
  return {
    group: g,
    background: tex.sky('#7fb6e6', '#f3d9b0'),
    fog: dusk ? new THREE.Fog('#d9b9a8', 90, 260) : new THREE.Fog('#c9d8e4', 90, 260),
    update(d, t, dt) {
      for (const w of walkers) {
        const z = -w.obj.position.z;
        if (Math.abs(z - d) > 110) continue;
        const legs = w.obj.userData.legs as THREE.Object3D[] | undefined;
        const kenney = w.obj.userData.walker as THREE.Object3D | undefined;
        if (kenney) {
          play(kenney, w.dir ? 'walk' : Math.abs(z - d) < 14 ? 'emote-yes' : 'idle', w.dir ? w.speed * 0.9 : 1);
          (kenney.userData.mixer as THREE.AnimationMixer).update(dt);
        }
        if (w.dir) {
          w.obj.position.z -= w.dir * w.speed * dt;
          // Walking toward −z means facing −z.
          if (kenney) w.obj.rotation.y = w.dir > 0 ? Math.PI : 0;
          legs?.forEach((l, i) => (l.rotation.x = Math.sin(t * 6 * w.speed + w.phase + i * Math.PI) * 0.5));
          if (!kenney) w.obj.position.y = 0.12 + Math.abs(Math.sin(t * 6 * w.speed + w.phase)) * 0.04;
        } else {
          // Watching: turn to follow the runner.
          w.obj.rotation.y = Math.atan2(-w.obj.position.x, z - d);
          if (!kenney) w.obj.position.y = 0.12 + Math.abs(Math.sin(t * 2 + w.phase)) * 0.02;
        }
      }
    },
  };
}

/** A house with real window frames, sills, cornices, shutters, a porch and a chimney, merged per material. Faces +x. */
function houseTemplate(color: string, seed: number, twoStorey: boolean, dusk = false): THREE.Group {
  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const add = (mat: THREE.Material, geo: THREE.BufferGeometry, x: number, y: number, z: number) => {
    geo.translate(x, y, z);
    if (!parts.has(mat)) parts.set(mat, []);
    parts.get(mat)!.push(geo);
  };
  const M = houseMats(color, seed, dusk);
  const w = 10 + (seed % 3);
  const h = twoStorey ? 6.2 : 4.4;
  const D = 9;
  const fx = D / 2;
  add(M.siding, new THREE.BoxGeometry(D, h, w), 0, h / 2, 0);
  add(M.stone, new THREE.BoxGeometry(D + 0.15, 0.5, w + 0.15), 0, 0.25, 0);
  // Cornice under the eaves and corner boards.
  for (const sx of [-1, 1]) add(M.trim, new THREE.BoxGeometry(0.55, 0.28, w + 0.7), sx * (fx + 0.12), h - 0.05, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(M.trim, new THREE.BoxGeometry(0.22, h, 0.22), sx * fx, h / 2, sz * (w / 2));
  // Gable roof along the street.
  const tri = new THREE.Shape();
  tri.moveTo(-fx - 0.6, 0);
  tri.lineTo(fx + 0.6, 0);
  tri.lineTo(0, twoStorey ? 3.2 : 2.8);
  tri.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(tri, { depth: w + 0.9, bevelEnabled: false });
  add(M.roof, roofGeo, 0, h + 0.05, -(w + 0.9) / 2);
  add(M.brick, new THREE.BoxGeometry(0.9, 2.6, 0.9), -1.8, h + 1.8, w / 2 - 1.6);
  // Windows: glass, frame, mullions, sill, header and shutters; ground floor and (if any) upper floor.
  const rows = twoStorey ? [1.9, 4.5] : [2.1];
  const cols = [-w / 2 + 1.8, w / 2 - 1.8, ...(twoStorey ? [0] : [])];
  for (const y of rows) {
    for (const z of cols) {
      if (y < 3 && Math.abs(z) < 0.5) continue; // the door goes there
      add(M.glass, new THREE.BoxGeometry(0.06, 1.35, 1.5), fx + 0.02, y, z);
      add(M.trim, new THREE.BoxGeometry(0.14, 0.13, 1.75), fx + 0.05, y + 0.74, z);
      add(M.trim, new THREE.BoxGeometry(0.14, 0.13, 1.75), fx + 0.05, y - 0.74, z);
      add(M.trim, new THREE.BoxGeometry(0.14, 1.6, 0.13), fx + 0.05, y, z + 0.82);
      add(M.trim, new THREE.BoxGeometry(0.14, 1.6, 0.13), fx + 0.05, y, z - 0.82);
      add(M.trim, new THREE.BoxGeometry(0.08, 1.35, 0.06), fx + 0.06, y, z);
      add(M.trim, new THREE.BoxGeometry(0.08, 0.06, 1.5), fx + 0.06, y + 0.1, z);
      add(M.trim, new THREE.BoxGeometry(0.34, 0.1, 2.0), fx + 0.15, y - 0.85, z);
      add(M.trim, new THREE.BoxGeometry(0.24, 0.2, 2.0), fx + 0.1, y + 0.92, z);
      for (const s of [-1, 1]) add(M.shutter, new THREE.BoxGeometry(0.06, 1.4, 0.5), fx + 0.05, y, z + s * 1.15);
    }
  }
  // Door with frame, step, and a little porch on two columns.
  add(M.door, new THREE.BoxGeometry(0.1, 2.2, 1.1), fx + 0.03, 1.6, 0);
  add(M.trim, new THREE.BoxGeometry(0.16, 0.18, 1.5), fx + 0.06, 2.8, 0);
  for (const s of [-1, 1]) add(M.trim, new THREE.BoxGeometry(0.16, 2.3, 0.15), fx + 0.06, 1.65, s * 0.66);
  add(M.stone, new THREE.BoxGeometry(2.0, 0.3, 3.0), fx + 1.0, 0.15, 0);
  add(M.stone, new THREE.BoxGeometry(0.6, 0.18, 1.6), fx + 2.2, 0.09, 0);
  for (const s of [-1, 1]) add(M.trim, new THREE.BoxGeometry(0.22, 2.7, 0.22), fx + 1.8, 1.65, s * 1.3);
  add(M.roof, new THREE.BoxGeometry(2.3, 0.2, 3.3), fx + 1.1, 3.05, 0);
  add(M.trim, new THREE.BoxGeometry(0.1, 0.25, 3.3), fx + 2.25, 2.92, 0);
  const g = new THREE.Group();
  for (const [mat, geos] of parts) {
    const m = new THREE.Mesh(mergeGeometries(geos.map((x) => (x.index ? x.toNonIndexed() : x))), mat);
    m.castShadow = mat !== M.glass;
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

function makeHouseMats(color: string, seed: number, dusk: boolean) {
  const roofs = ['#5d4037', '#4e5560', '#7f3b2c', '#3d4a3a'];
  const doors = ['#7a2e24', '#1e4d6b', '#2f5d3a', '#3b2a4a'];
  const shutters = ['#2b3a55', '#3d5a3a', '#5a2e2e', '#444444'];
  return {
    siding: std('#fff', 0.85, { map: tex.siding(color) }),
    trim: std('#fbfaf5', 0.55),
    roof: std(roofs[seed % 4], 0.85),
    glass: new THREE.MeshPhysicalMaterial({ color: '#8fb3c9', roughness: 0.05, metalness: 0.1, clearcoat: 1, emissive: '#ffd89a', emissiveIntensity: dusk ? 1.1 : 0.08 }),
    door: std(doors[seed % 4], 0.45),
    shutter: std(shutters[(seed + 1) % 4], 0.6),
    brick: std('#8e4a35', 0.9),
    stone: std('#b9b2a3', 0.9),
  };
}

const houseMatCache = new Map<string, ReturnType<typeof makeHouseMats>>();
function houseMats(color: string, seed: number, dusk: boolean) {
  const key = `${color}:${seed % 4}:${dusk}`;
  if (!houseMatCache.has(key)) houseMatCache.set(key, makeHouseMats(color, seed, dusk));
  return houseMatCache.get(key)!;
}

/** A handful of everyday people (archetypes in plain clothes), cloned along the sidewalks. */
function bystanderTemplates(): THREE.Object3D[] {
  const looks = [
    { top: '#c0392b', legs: '#2c3e50' },
    { top: '#f1c40f', legs: '#34495e', hair: '#8b5a2b', skin: '#e0b391' },
    { top: '#27ae60', legs: '#2d2d2d', skin: '#8d5a3b' },
    { top: '#ecf0f1', legs: '#3b5998', hair: '#d9c07a', skin: '#f1c9a5' },
    { top: '#8e44ad', legs: '#222', skin: '#a26a45', hair: '#111' },
    { top: '#e67e22', legs: '#4a4a4a', hair: '#bdbdbd', skin: '#e8b996' },
  ];
  return looks.map((l, i) => {
    const p = makePerson(l);
    if (i === 2) {
      // Dog walker.
      const dog = makeDog();
      dog.scale.setScalar(0.8);
      dog.position.set(0.6, 0, 0.6);
      p.add(dog);
    }
    if (i === 4) {
      // Phone out, of course.
      p.add(box(0.08, 0.14, 0.02, std('#111', 0.3, { emissive: '#7fd3ff', emissiveIntensity: 1 }), 0.15, 1.3, 0.3, false));
    }
    return p;
  });
}

function livingEnv(track: Track, petDoor = false): Env {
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
    // Kenney furniture faces +z; turn it to face the rug.
    const face = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    const fm =
      kind === 0 ? model('furniture/loungeSofaLong', { len: 62, anchor: 'center', rotateY: face })
      : kind === 1 ? model('furniture/lampRoundFloor', { h: 52, anchor: 'center' })
      : kind === 2 ? model('furniture/bookcaseOpen', { h: 60, anchor: 'center', rotateY: face })
      : model(i % 8 === 3 ? 'furniture/bear' : 'furniture/pottedPlant', { h: i % 8 === 3 ? 22 : 32, anchor: 'center', rotateY: face });
    if (fm) {
      grp.add(fm);
      if (kind === 1) {
        const light = new THREE.PointLight('#ffcf7a', 900, 90, 1.6);
        light.position.set(-side * 4, 42, 0);
        grp.add(light);
      }
    } else if (kind === 0) {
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
    const kt = model('furniture/tableCoffee', { w: 30, h: 14.6, len: 18, stretch: true, anchor: 'center' });
    if (kt) {
      kt.position.z = -z;
      g.add(kt);
      continue;
    }
    const t = new THREE.Group();
    t.position.z = -z;
    t.add(box(30, 1.6, 18, wood, 0, 13.5, 0));
    for (const lx of [-13, 13]) for (const lz of [-7.5, 7.5]) t.add(box(1.4, 12.7, 1.4, wood, lx, 6.35, lz));
    g.add(t);
  }

  // Far wall: the Smart TV backs up against it (or the pet door out to the street).
  if (!petDoor) g.add(box(100, 75, 1, wallMat, 0, 37.5, -(track.length + 130), false));

  batchStatic(g);
  if (petDoor) {
    const door = makePetDoor();
    door.position.z = -(track.length + 3);
    door.name = 'petDoor';
    g.add(door);
  }
  return {
    group: g,
    background: tex.sky('#2a1d14', '#5a4130'),
    fog: new THREE.Fog('#4a3526', 70, 190),
  };
}

// ---------- Downtown ----------

const SHOPS = ['BREW HA-HA', 'PHONE FIX 4 U', 'DOLLAR-ISH', 'GYM (CLOSED)', 'TOAST & CO', 'SOCKS R US', 'NOODLE NOOK', 'CASH 4 STUFF', 'YOGA-ISH', 'THE DONUT HOLE'];

function facadeTex(color: string, rows: number, cols: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = color;
  g.fillRect(0, 0, 256, 256);
  const cw = 256 / cols;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const lit = Math.random() < 0.25;
      g.fillStyle = lit ? '#ffe7a8' : '#5d7487';
      g.fillRect(k * cw + cw * 0.18, r * rh + rh * 0.2, cw * 0.64, rh * 0.6);
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillRect(k * cw + cw * 0.14, r * rh + rh * 0.82, cw * 0.72, rh * 0.06);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function downtownEnv(track: Track): Env {
  const g = new THREE.Group();
  const L = track.length + 260;
  const road = new THREE.Mesh(new THREE.PlaneGeometry(8.2, L), std('#fff', 0.92, { map: tex.asphalt(), envMapIntensity: 0.25 }));
  road.rotation.x = -Math.PI / 2;
  road.position.z = -L / 2 + 60;
  road.receiveShadow = true;
  g.add(road);
  for (const side of [-1, 1]) {
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(6, L), std('#fff', 0.95, { map: tex.sidewalk() }));
    (walk.material as THREE.MeshStandardMaterial).map!.repeat.set(2, L / 3);
    walk.rotation.x = -Math.PI / 2;
    walk.position.set(side * 7.1, 0.12, -L / 2 + 60);
    walk.receiveShadow = true;
    g.add(walk, box(0.25, 0.14, L, std('#b6b1a6'), side * 4.15, 0.07, -L / 2 + 60, false));
  }
  const dashMat = std('#f3efe2', 0.6);
  const dashGeo = new THREE.PlaneGeometry(0.12, 2.6);
  for (let z = -40; z < L - 60; z += 7) {
    for (const x of [-LW / 2, LW / 2]) {
      const d = new THREE.Mesh(dashGeo, dashMat);
      d.rotation.x = -Math.PI / 2;
      d.position.set(x, 0.01, -z);
      g.add(d);
    }
  }
  // Crosswalks and traffic lights every block.
  const zebra = std('#f3efe2', 0.6);
  const pole = std('#2b2f33', 0.5, { metalness: 0.6 });
  for (let z = 60; z < L - 80; z += 110) {
    for (let x = -3.6; x <= 3.6; x += 0.9) g.add(box(0.5, 0.02, 3, zebra, x, 0.015, -z, false));
    for (const side of [-1, 1]) {
      g.add(box(0.18, 4.4, 0.18, pole, side * 4.6, 2.2, -z + 2.5));
      const head = box(0.4, 1.1, 0.35, std('#222', 0.5), side * 4.6, 4.7, -z + 2.5);
      g.add(head);
      ['#c62828', '#f2b632', '#2fbf5f'].forEach((c, i) => g.add(box(0.26, 0.26, 0.05, std(c, 0.3, { emissive: c, emissiveIntensity: i === 2 ? 1.2 : 0.15 }), side * 4.6, 5.05 - i * 0.33, -z + 2.32, false)));
    }
  }
  // Buildings: a continuous street wall with shopfronts, awnings and signs.
  const colors = ['#c9b79c', '#a8a39a', '#b5655a', '#8c9aa6', '#d6c8a8', '#7d8b74', '#b0a090'];
  const facades = colors.map((c) => facadeTex(c, 8, 4));
  const glass = new THREE.MeshPhysicalMaterial({ color: '#6f8fa6', roughness: 0.05, metalness: 0.2, clearcoat: 1 });
  const awnings = ['#c0392b', '#1e7f55', '#2b4a8a', '#e0a526', '#6b3f7a'].map((c) => std(c, 0.8));
  const roofTrim = std('#e9e4da', 0.6);
  const leaf = std('#4f8a3a', 0.9);
  const planter = std('#7a7066', 0.8);
  let k = 0;
  for (const side of [-1, 1]) {
    for (let z = -40; z < L - 80; k++) {
      const w = 10 + ((k * 7) % 9);
      const h = 10 + ((k * 13) % 26);
      const D = 14;
      const x = side * (10.1 + D / 2);
      const mat = std('#fff', 0.85, { map: facades[k % facades.length] });
      mat.map = mat.map!.clone();
      mat.map.wrapS = mat.map.wrapT = THREE.RepeatWrapping;
      mat.map.repeat.set(w / 12, h / 24);
      mat.map.needsUpdate = true;
      const zc = -(z + w / 2);
      const tall = h > 26;
      const bld = hasModel('commercial/building-a')
        ? model(tall ? `commercial/building-skyscraper-${'abcde'[k % 5]}` : `commercial/building-${'abcdefghijklmn'[(k * 5) % 14]}`, { len: w - 0.3, anchor: 'center', rotateY: side > 0 ? -Math.PI / 2 : Math.PI / 2 })
        : null;
      if (bld) {
        // Kenney buildings, front face set on the sidewalk line.
        bld.updateMatrixWorld(true);
        const bb = new THREE.Box3().setFromObject(bld);
        const depth = bb.max.x - bb.min.x;
        bld.position.set(side * (10.1 + depth / 2), 0, zc);
        g.add(bld);
      } else {
        g.add(box(D, h, w - 0.3, mat, x, h / 2, zc));
        g.add(box(D + 0.4, 0.5, w - 0.1, roofTrim, x, h + 0.25, zc, false));
      }
      // Shopfront: glass band, awning, sign.
      const fx = x - side * (D / 2 + 0.05);
      g.add(box(0.1, 2.6, w - 1.2, glass, fx, 1.5, zc, false));
      const aw = box(1.6, 0.12, w - 1.2, awnings[k % awnings.length], fx - side * 0.8, 3.2, zc, false);
      aw.rotation.z = side * 0.25;
      g.add(aw);
      const sign = tex.sign([SHOPS[k % SHOPS.length]], ['#1a2230', '#7a2e24', '#1e4d6b'][k % 3], '#ffe7a8', 512, 96);
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w - 2, 7), 1.0), std('#fff', 0.5, { map: sign, emissive: '#ffffff', emissiveMap: sign, emissiveIntensity: 0.35 }));
      sg.position.set(fx - side * 0.06, 4.0, zc);
      sg.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      g.add(sg);
      // Rooftop billboard on some.
      if (k % 4 === 1) {
        const ad = tex.sign([['BUY NOW', 'THINK LATER'][k % 2], 'limited time*'], '#ffd23f', '#c0262d', 512, 256);
        const bb = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), std('#fff', 0.5, { map: ad, emissive: '#ffffff', emissiveMap: ad, emissiveIntensity: 0.4 }));
        bb.position.set(x - side * 2, h + 3.2, zc);
        bb.rotation.y = side > 0 ? -Math.PI / 2 + 0.35 : Math.PI / 2 - 0.35;
        g.add(bb, box(0.3, 3, 0.3, pole, x - side * 2, h + 1.5, zc, false));
      }
      // Street tree in a planter.
      if (k % 2 === 0) {
        g.add(box(1.4, 0.6, 1.4, planter, side * 5.4, 0.42, zc));
        g.add(box(0.25, 2.4, 0.25, std('#6b4a32', 0.9), side * 5.4, 1.8, zc));
        const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6, 2), leaf);
        crown.position.set(side * 5.4, 3.6, zc);
        crown.castShadow = true;
        g.add(crown);
      }
      z += w;
    }
  }
  batchStatic(g);
  // Lots of people downtown (kept separate: they move).
  const people = bystanderTemplates();
  const walkers: { obj: THREE.Object3D; dir: number; speed: number; phase: number }[] = [];
  for (let z = -20, i = 0; z < L - 80; z += 6 + (i % 4) * 2, i++) {
    const side = i % 2 ? 1 : -1;
    const p = person(i * 5 + 1, people);
    p.userData.dynamic = true;
    const dir = i % 3 === 0 ? 0 : i % 2 ? 1 : -1;
    p.position.set(side * (5.2 + ((i * 7) % 30) / 10), 0.12, -z);
    p.rotation.y = dir > 0 ? 0 : dir < 0 ? Math.PI : side > 0 ? -Math.PI / 2 : Math.PI / 2;
    g.add(p);
    walkers.push({ obj: p, dir, speed: 1.1 + (i % 3) * 0.3, phase: i });
  }
  return {
    group: g,
    background: tex.sky('#7fb6e6', '#f3d9b0'),
    fog: new THREE.Fog('#c9d3dc', 80, 250),
    update: walkerUpdate(walkers),
  };
}

function walkerUpdate(walkers: { obj: THREE.Object3D; dir: number; speed: number; phase: number }[]) {
  return (d: number, t: number, dt: number) => {
    for (const w of walkers) {
      const z = -w.obj.position.z;
      if (Math.abs(z - d) > 110) continue;
      const legs = w.obj.userData.legs as THREE.Object3D[] | undefined;
      if (w.dir) {
        w.obj.position.z -= w.dir * w.speed * dt;
        legs?.forEach((l, i) => (l.rotation.x = Math.sin(t * 6 * w.speed + w.phase + i * Math.PI) * 0.5));
        const kenney = w.obj.userData.walker as THREE.Object3D | undefined;
        if (kenney) {
          w.obj.rotation.y = w.dir > 0 ? Math.PI : 0;
          play(kenney, 'walk', w.speed * 0.9);
          (kenney.userData.mixer as THREE.AnimationMixer).update(dt);
        } else w.obj.position.y = 0.12 + Math.abs(Math.sin(t * 6 * w.speed + w.phase)) * 0.04;
      } else {
        w.obj.rotation.y = Math.atan2(-w.obj.position.x, z - d);
        const kenney = w.obj.userData.walker as THREE.Object3D | undefined;
        if (kenney) {
          play(kenney, 'idle');
          (kenney.userData.mixer as THREE.AnimationMixer).update(dt);
        }
      }
    }
  };
}

// ---------- Kitchen ----------

function kitchenEnv(track: Track, petDoor: boolean): Env {
  const g = new THREE.Group();
  const L = track.length + 200;
  const tiles = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d')!;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      x.fillStyle = (i + j) % 2 ? '#2f3a44' : '#eceae3';
      x.fillRect(i * 64, j * 64, 64, 64);
    }
    x.strokeStyle = '#8a8a80';
    x.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      x.beginPath();
      x.moveTo(i * 64, 0);
      x.lineTo(i * 64, 256);
      x.moveTo(0, i * 64);
      x.lineTo(256, i * 64);
      x.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  })();
  tiles.repeat.set(120 / 14.4, L / 14.4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, L), new THREE.MeshPhysicalMaterial({ map: tiles, roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.15 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -L / 2 + 40;
  floor.receiveShadow = true;
  g.add(floor);
  // A kitchen runner mat marks the three lanes.
  const mat = (() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 64;
    const x = c.getContext('2d')!;
    x.fillStyle = '#3b3f45';
    x.fillRect(0, 0, 512, 64);
    ['#b8553a', '#d9a441', '#b8553a'].forEach((col, i) => {
      x.fillStyle = col;
      x.fillRect(22 + i * 160, 0, 148, 64);
    });
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, L / 10);
    return t;
  })();
  const runner = new THREE.Mesh(new THREE.PlaneGeometry(LW * 3 + 1.0, L), std('#fff', 1, { map: mat }));
  runner.rotation.x = -Math.PI / 2;
  runner.position.set(0, 0.02, -L / 2 + 40);
  runner.receiveShadow = true;
  g.add(runner);
  // Cabinets ×30: 27 m to the counter, doors with handles, a counter slab, backsplash, upper cabinets.
  const cab = std('#5f7a8a', 0.6);
  const cabDoor = std('#6f8c9c', 0.55);
  const handle = std('#d9dde0', 0.15, { metalness: 1 });
  const counter = new THREE.MeshPhysicalMaterial({ color: '#e8e2d6', roughness: 0.3, clearcoat: 0.6 });
  const splash = std('#cfe3e6', 0.4);
  for (const side of [-1, 1]) {
    g.add(box(24, 27, L, cab, side * 32, 13.5, -L / 2 + 40));
    g.add(box(26, 2, L, counter, side * 31, 28, -L / 2 + 40));
    g.add(box(1, 30, L, splash, side * 44, 44, -L / 2 + 40, false));
    g.add(box(18, 22, L, cab, side * 36, 70, -L / 2 + 40));
    for (let z = 10; z < L - 40; z += 18) {
      g.add(box(0.6, 22, 16, cabDoor, side * 19.8, 14, -z, false));
      g.add(box(0.8, 5, 0.8, handle, side * 19.3, 20, -z + 6, false));
    }
  }
  // Giant things on the counters (Kenney appliances at 1/30 scale to you).
  const appliances = ['furniture/kitchenCoffeeMachine', 'furniture/kitchenMicrowave', 'furniture/kitchenBlender', 'furniture/toaster', 'furniture/radio', 'food/carton', 'food/bowl-cereal'];
  if (hasModel('furniture/kitchenMicrowave')) {
    for (let z = 30, i = 0; z < L - 80; z += 55, i++) {
      const side = i % 2 ? 1 : -1;
      const key = appliances[i % appliances.length];
      const a = model(key, { h: key.includes('Microwave') ? 11 : key.includes('bowl') ? 5 : 14, anchor: 'center', rotateY: side > 0 ? -Math.PI / 2 : Math.PI / 2 });
      if (a) {
        a.position.set(side * 31, 29, -z);
        g.add(a);
      }
      if (i % 5 === 2) {
        const f = model('furniture/kitchenFridgeLarge', { h: 70, anchor: 'center', rotateY: side > 0 ? -Math.PI / 2 : Math.PI / 2 });
        if (f) {
          f.position.set(side * 46, 0, -z - 25);
          g.add(f);
        }
      }
    }
  }
  // Crumbs of a giant breakfast on the floor beside the lanes, at your eye level.
  const dropped: [string, number][] = [['food/apple', 3], ['food/donut-sprinkles', 2.2], ['food/carton', 7], ['food/cookie-chocolate', 0.9], ['food/soda-bottle', 9], ['food/banana', 2.4], ['food/cup-coffee', 5], ['food/pizza-box', 1.2]];
  if (hasModel('food/apple')) {
    for (let z = 22, i = 0; z < L - 80; z += 16 + (i % 3) * 7, i++) {
      const [key, h] = dropped[(i * 5) % dropped.length];
      const side = (i * 7) % 3 === 0 ? 1 : -1;
      const m = model(key, { h, anchor: 'center' });
      if (!m) continue;
      m.position.set(side * (9.5 + ((i * 13) % 7)), 0, -z);
      m.rotation.y = i * 1.3;
      g.add(m);
    }
  }
  const kettle = std('#c0392b', 0.25, { metalness: 0.4 });
  const fruit = [std('#e74c3c', 0.5), std('#f1c40f', 0.5), std('#27ae60', 0.5)];
  for (let z = 40, i = 0; z < L - 80; z += 90, i++) {
    const side = i % 2 ? 1 : -1;
    if (i % 3 === 0) {
      const k2 = new THREE.Mesh(new THREE.CylinderGeometry(6, 7, 14, 24), kettle);
      k2.position.set(side * 30, 36, -z);
      g.add(k2);
    } else {
      for (let f = 0; f < 4; f++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 12), fruit[(f + i) % 3]);
        s.position.set(side * (28 + (f % 2) * 4), 32 + Math.floor(f / 2) * 4, -z + (f - 1.5) * 3);
        s.castShadow = true;
        g.add(s);
      }
    }
  }
  // Far wall (or the pet door out to the street).
  if (!petDoor) g.add(box(100, 90, 1, splash, 0, 45, -(track.length + 130), false));
  batchStatic(g);
  if (petDoor) {
    const door = makePetDoor();
    door.position.z = -(track.length + 3);
    door.name = 'petDoor';
    g.add(door);
  }
  return {
    group: g,
    background: tex.sky('#3a3f45', '#c9c4b8'),
    fog: new THREE.Fog('#bdb6a8', 80, 220),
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

// ---------- static batching ----------

/**
 * Merge all static scenery meshes into one mesh per material per 80 m chunk of
 * track, so a street of hundreds of houses, trees, fences and dashes costs a
 * few dozen draw calls instead of thousands, while chunks behind or far ahead
 * are still culled. Objects marked `userData.dynamic` (bystanders) are kept.
 */
function batchStatic(root: THREE.Group, chunk = 80): void {
  root.updateMatrixWorld(true);
  const buckets = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; shadow: boolean }>();
  const remove: THREE.Object3D[] = [];
  const visit = (o: THREE.Object3D) => {
    if (o.userData.dynamic) return;
    if (o instanceof THREE.Mesh && !Array.isArray(o.material) && !(o instanceof THREE.InstancedMesh)) {
      const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
      for (const name of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name);
      if (!geo.attributes.uv) return;
      geo.computeBoundingBox();
      const zc = Math.floor(-((geo.boundingBox!.min.z + geo.boundingBox!.max.z) / 2) / chunk);
      const key = `${o.material.uuid}:${zc}`;
      if (!buckets.has(key)) buckets.set(key, { mat: o.material, geos: [], shadow: false });
      const b = buckets.get(key)!;
      b.geos.push(geo);
      b.shadow ||= o.castShadow;
      remove.push(o);
      return;
    }
    for (const c of o.children) visit(c);
  };
  for (const c of [...root.children]) visit(c);
  for (const o of remove) o.parent?.remove(o);
  for (const b of buckets.values()) {
    const merged = mergeGeometries(b.geos);
    if (!merged) continue;
    const m = new THREE.Mesh(merged, b.mat);
    m.castShadow = b.shadow;
    m.receiveShadow = true;
    root.add(m);
  }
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
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.1, 290);
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private env: Env | null = null;
  private envKey = '';
  private live = new Map<number, Live>();
  private runner: Runner;
  /** Footfalls so far, for footstep sounds. */
  get strides() {
    return this.runner.strides;
  }
  private ufo = makeUfo();
  private sparkles = new Sparkles();
  private cart: THREE.Group | null = null;
  private tv: THREE.Group | null = null;
  private tvScreen: TvScreen | null = null;
  private chaser: THREE.Group | null = null;
  private ice: THREE.Mesh | null = null;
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
  private gear: THREE.Object3D | null = null;
  private van = makeAgencyVan();
  /** How far ahead of you the Agency van is (negative = behind, catching up). */
  private vanAhead = 1.5;
  /** Per-stage moment props (front door, stalled cars, choice signs), rebuilt with the stage. */
  private moments = new THREE.Group();
  /** Pose walls by gate id (track gates are built with the stage; the TV's appear as it sends them). */
  private walls = new Map<number, THREE.Group>();
  private lavaMat = lavaMaterial();
  private mower = makeMower();
  private catChaser = makeCatChaser();
  /** Where the pursuer is drawn behind you, m. */
  private pursuerBack = 30;
  private pursuerX = 0;
  /** 0..1: the camera pulls back while something chases you, so you can see it. */
  private pursuitK = 0;
  private tvBeam = makeTvBeam();
  private gloves: THREE.Object3D[] = [];
  private wipe = 0;
  private flyer = makeUfo();
  private mother = makeMothership();
  private revealed = false;
  private swingT = 0;
  private gearKind: string | null = null;
  private chevrons: THREE.Mesh[][] = [];
  private warnUntil = new Map<number, number>();
  private camDip = 0;
  private roll = 0;
  private sky = new Sky();
  private envOutdoor: THREE.Texture;
  private envIndoor: THREE.Texture;
  /** Direction to the sun (outdoors): low late-afternoon light from ahead-left. */
  private sunDir = new THREE.Vector3(-32, 26, -8).normalize();

  constructor(canvas: HTMLCanvasElement, look: RunnerLook) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;

    // Reflections: the real sky outdoors (van paint, coins, glass), a warm room indoors.
    const u = this.sky.material.uniforms;
    u.turbidity.value = 2.2;
    u.rayleigh.value = 1.4;
    u.mieCoefficient.value = 0.006;
    u.mieDirectionalG.value = 0.86;
    u.sunPosition.value.copy(this.sunDir);
    this.sky.scale.setScalar(320);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const skyScene = new THREE.Scene();
    const skyCopy = new Sky();
    skyCopy.material.uniforms = THREE.UniformsUtils.clone(u);
    skyCopy.material.uniforms.showSunDisc.value = 0;
    skyCopy.scale.setScalar(450);
    skyScene.add(skyCopy);
    this.envOutdoor = pmrem.fromScene(skyScene, 0).texture;
    this.envIndoor = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envOutdoor;
    pmrem.dispose();
    this.scene.add(this.sky);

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
    // Soft shadow edges (PCF with a blur radius).
    this.sun.shadow.radius = 4;
    this.sun.shadow.blurSamples = 12;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.hemi, this.sun, this.sun.target, this.ufo, this.sparkles.group);
    this.van.visible = this.mother.visible = false;
    this.flyer.scale.setScalar(2.2);
    this.mower.visible = this.catChaser.visible = false;
    this.scene.add(this.van, this.flyer, this.mother, this.moments, this.mower, this.catChaser, this.tvBeam);

    // Chevrons that light up in a lane when something is coming down it.
    const chevShape = new THREE.Shape();
    chevShape.moveTo(-0.8, 0);
    chevShape.lineTo(0, 0.7);
    chevShape.lineTo(0.8, 0);
    chevShape.lineTo(0.8, -0.35);
    chevShape.lineTo(0, 0.35);
    chevShape.lineTo(-0.8, -0.35);
    chevShape.closePath();
    const chevGeo = new THREE.ShapeGeometry(chevShape);
    chevGeo.rotateX(-Math.PI / 2);
    for (let lane = 0; lane < 3; lane++) {
      this.chevrons.push(
        [0, 1, 2].map(() => {
          const m = new THREE.Mesh(chevGeo, new THREE.MeshBasicMaterial({ color: '#ff5a2a', transparent: true, opacity: 0, depthWrite: false }));
          m.visible = false;
          this.scene.add(m);
          return m;
        }),
      );
    }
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
    const next = sim.stages[sim.stageIndex + 1];
    const petDoor = !!next && transitionBetween(s, next) === 'grow';
    const env = s.env ?? (s.setting === 'outdoor' ? 'residential' : 'living');
    this.env =
      env === 'downtown' ? downtownEnv(sim.track) : env === 'kitchen' ? kitchenEnv(sim.track, petDoor) : env === 'living' ? livingEnv(sim.track, petDoor) : residentialEnv(sim.track, !!s.dusk);
    this.setSky(!!s.dusk);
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
    this.buildMoments(sim, !!next && transitionBetween(s, next) === 'shrink');
    this.vanAhead = s.chapter?.van ? 1.5 : 70;
    this.envKey = key;
    this.scene.add(this.env.group);
    this.scene.fog = this.env.fog;
    this.sky.visible = s.setting === 'outdoor';
    this.scene.background = this.sky.visible ? null : this.env.background;
    this.scene.environment = this.sky.visible ? this.envOutdoor : this.envIndoor;
    this.scene.environmentIntensity = this.sky.visible ? (s.dusk ? 0.6 : 0.35) : 0.55;
    if (s.setting === 'outdoor' && s.dusk) {
      // Golden hour, not night: warm low sun plus plenty of sky fill so obstacles read clearly.
      this.sun.color.set('#ffb070');
      this.sun.intensity = 3.2;
      this.hemi.color.set('#e6d2f0');
      this.hemi.groundColor.set('#6a5550');
      this.hemi.intensity = 1.25;
    } else if (s.setting === 'outdoor') {
      // Low late-afternoon sun from the left-front.
      this.sun.color.set('#ffe2b8');
      this.sun.intensity = 3.4;
      this.hemi.color.set('#cfe6ff');
      this.hemi.groundColor.set('#6b5a3a');
      this.hemi.intensity = 0.5;
    } else {
      this.sun.color.set('#ffd9a0');
      this.sun.intensity = 1.9;
      this.hemi.color.set('#ffdcb0');
      this.hemi.groundColor.set('#3a2618');
      this.hemi.intensity = 0.7;
    }
    if (s.boss && s.boss !== 'salesman') {
      this.tvScreen = new TvScreen();
      // The Jumbotron's body is its truck (an obstacle); the others are built here.
      this.tv = s.boss === 'tv' ? makeTvOnStand(this.tvScreen) : s.boss === 'fridge' ? makeFridgeBoss(this.tvScreen) : s.boss === 'bills' ? makeBillsBoss(this.tvScreen) : null;
      if (this.tv) {
        this.tv.visible = false;
        this.scene.add(this.tv);
      }
    }
    if (s.boss === 'salesman') {
      this.cart = makeGolfCart();
      this.cart.visible = false;
      this.scene.add(this.cart);
    }
    this.ufo.visible = false;
  }

  private skyKey = '';
  /** Sun and sky for the stage: afternoon, or low and warm at dusk. Rebuilds the reflections. */
  private setSky(dusk: boolean) {
    const key = dusk ? 'dusk' : 'day';
    if (key === this.skyKey) return;
    this.skyKey = key;
    this.sunDir.set(dusk ? -30 : -32, dusk ? 5 : 26, dusk ? -24 : -8).normalize();
    this.renderer.toneMappingExposure = 0.95;
    const u = this.sky.material.uniforms;
    u.turbidity.value = dusk ? 6 : 2.2;
    u.rayleigh.value = dusk ? 3 : 1.4;
    u.sunPosition.value.copy(this.sunDir);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const skyScene = new THREE.Scene();
    const copy = new Sky();
    copy.material.uniforms = THREE.UniformsUtils.clone(u);
    copy.material.uniforms.showSunDisc.value = 0;
    copy.scale.setScalar(320);
    skyScene.add(copy);
    this.envOutdoor.dispose();
    this.envOutdoor = pmrem.fromScene(skyScene, 0).texture;
    pmrem.dispose();
  }

  /** Reset per-run visuals (retry / restart). */
  resetStage() {
    this.revealed = false;
    this.envKey = '';
    this.beamT = -1;
  }

  onHit() {
    this.shake = 0.5;
    this.hitFlash = 1;
    this.kick = 1;
  }

  /** Landing: camera dip and a puff of dust, scaled by how hard you came down. */
  onLand(sim: RunnerSim, vy: number) {
    const hard = Math.min(1, Math.abs(vy) / 14);
    this.camDip = Math.max(this.camDip, 0.08 + hard * 0.25);
    this.kick = Math.max(this.kick, hard * 0.45);
    this.sparkles.burst(new THREE.Vector3(sim.x, sim.y + 0.05, -sim.d), Math.round(4 + hard * 8), sim.stage.setting === 'outdoor' ? '#d9d2c4' : '#e9dcc0', 2);
  }

  /** Props for this stage's moments: your front door, choice signs, pose walls, lava and floor moves. */
  private buildMoments(sim: RunnerSim, door: boolean) {
    for (const c of [...this.moments.children]) this.moments.remove(c);
    this.walls.clear();
    if (door) {
      const f = makeFrontDoor();
      f.position.z = -(sim.track.length + TUNE.doorDist + 0.4);
      this.moments.add(f);
    }
    const bl = sim.track.beatLen;
    for (const m of sim.track.moments) {
      if (m.kind === 'choice') {
        for (const [lane, text, color] of [[-1, m.left, '#2f6fb0'], [1, m.right, '#c0392b']] as const) {
          if (!text) continue;
          const sgn = makeChoiceSign(text, color);
          sgn.position.set(lane * LW, 0, -(m.z + 0.3));
          sgn.userData.bob = true;
          this.moments.add(sgn);
        }
      } else if (m.kind === 'lava') {
        const step = bl * (m.rate ?? 2);
        (m.lanes ?? []).forEach((safe, i) => {
          for (const lane of [-1, 0, 1] as const) {
            const t = makeLavaTile(step, lane === safe, this.lavaMat);
            t.position.set(lane * LW, 0, -(m.z + i * step));
            this.moments.add(t);
          }
        });
      } else if (m.kind === 'dance') {
        [...(m.steps ?? '')].forEach((mv, i) => {
          if (mv === '.') return;
          const t = makeMoveTile(mv);
          t.position.z = -sim.danceStepZ(m, i);
          t.userData.dance = { m, i };
          this.moments.add(t);
        });
      }
    }
  }

  /** A pose wall for each gate within view (made on demand: the TV sends its own). */
  private syncWalls(sim: RunnerSim, dt: number) {
    for (const g of sim.gates) {
      if (g.z - sim.d > VIEW_AHEAD || this.walls.has(g.id)) continue;
      const w = makePoseWall(g.pose, g.who);
      w.position.z = -g.z;
      w.userData.gate = g;
      w.userData.t = 0;
      this.walls.set(g.id, w);
      this.moments.add(w);
    }
    for (const [id, w] of this.walls) {
      const g = w.userData.gate as import('./sim').Gate;
      // The TV's walls ride its beam in toward you, out of the screen.
      if (g.who === 'tv') {
        const k = THREE.MathUtils.clamp((g.z - sim.d) / 30, 0, 1);
        w.scale.set(1 - k * 0.6, 1 - k * 0.6, 1);
      }
      if (g.done) {
        w.userData.t += dt;
        const t = w.userData.t as number;
        const mat = w.userData.wallMat as THREE.MeshStandardMaterial;
        if (g.ok) {
          // You went through it: it bursts outward and fades.
          w.scale.set(1 + t * 1.5, 1 + t * 0.6, 1);
          w.position.y = t * 1.5;
          mat.opacity = Math.max(0, 1 - t * 2.5);
          mat.transparent = true;
          mat.emissive.set('#3dff7a');
          mat.emissiveIntensity = Math.max(0, 1 - t * 3);
        } else {
          // Wrong shape: you crash through and it topples behind you.
          w.rotation.x = Math.min(Math.PI / 2, t * 4);
          mat.emissive.set('#ff2a2a');
          mat.emissiveIntensity = Math.max(0, 0.8 - t * 2);
        }
        if (t > 1.5 || g.z < sim.d - 30) {
          this.moments.remove(w);
          this.walls.delete(id);
        }
      }
    }
  }

  /** Moments each frame: walls, lava, floor moves, sign arrows, the pursuers, the TV's beam. */
  private renderMoments(sim: RunnerSim, dt: number) {
    this.syncWalls(sim, dt);
    // Lava churns.
    const map = this.lavaMat.map;
    if (map) map.offset.set(Math.sin(this.time * 0.6) * 0.05, -this.time * 0.15);
    this.lavaMat.emissiveIntensity = 1 + Math.sin(this.time * 5) * 0.15;
    const beat = sim.beat;
    for (const o of this.moments.children) {
      if (o.userData.bob) {
        const arrow = o.getObjectByName('arrow');
        if (arrow) arrow.position.y = 2.8 + Math.sin(this.time * 5) * 0.12;
      }
      const dance = o.userData.dance as { m: import('./content').PlacedMoment; i: number } | undefined;
      if (dance) {
        const mat = o.userData.tileMat as THREE.MeshStandardMaterial;
        const res = dance.m.results?.[dance.i];
        // Pulse on the beat; green when hit, red when missed.
        const pulse = Math.pow(1 - (((beat % 1) + 1) % 1), 3);
        mat.emissive.set(res === true ? '#3dff7a' : res === false ? '#ff3a3a' : '#ffffff');
        mat.emissiveIntensity = res === undefined ? 0.45 + pulse * 0.9 : 1.2;
      }
    }
    this.renderPursuer(sim, dt);
    // The Smart TV's autoplay beam.
    const b = sim.boss;
    const beam = this.tvBeam;
    beam.visible = b instanceof TvBoss && (b.firing || b.charge > 0.05) && b.state === 'beam';
    if (beam.visible && b instanceof TvBoss) {
      const from = -(sim.d + b.gap) + 0.2;
      const to = -sim.d + 0.4;
      const len = Math.max(0.1, to - from);
      const core = beam.userData.core as THREE.Mesh;
      const halo = beam.userData.halo as THREE.Mesh;
      const w = b.firing ? 1 + Math.sin(this.time * 40) * 0.1 : b.charge * 0.3;
      beam.position.set(b.x, 1.5, (from + to) / 2);
      core.scale.set(w, len, w);
      halo.scale.set(w * (b.reflected > 0 ? 1.6 : 1), len, w * (b.reflected > 0 ? 1.6 : 1));
      (core.material as THREE.MeshBasicMaterial).color.set(b.reflected > 0 ? '#fff6a0' : '#9ff4ff');
    }
  }

  /** The mower (outdoors) or Mittens (indoors) behind you while a chase is on. */
  private renderPursuer(sim: RunnerSim, dt: number) {
    const p = sim.pursuit;
    const cat = p?.m.who === 'cat' || (!p && this.catChaser.visible);
    const obj = cat ? this.catChaser : this.mower;
    const other = cat ? this.mower : this.catChaser;
    other.visible = false;
    // Draw the real gap squeezed into what the camera can see (1.2..6 m behind you).
    const want = p ? 1.2 + Math.min(1, Math.max(0, (p.gap - 1) / 18)) * 4.8 : 40;
    this.pursuerBack += (want - this.pursuerBack) * Math.min(1, dt * (p ? 3 : 1));
    obj.visible = this.pursuerBack < 30 && sim.phase === 'running';
    if (!obj.visible) return;
    const t = this.time;
    // Half a lane to the side, so it never hides you.
    const side = (sim.x <= 0 ? 1 : -1) * (cat ? 2.6 : 1.3);
    this.pursuerX += (sim.x + side - this.pursuerX) * Math.min(1, dt * 3);
    obj.position.set(this.pursuerX, 0, -sim.d + this.pursuerBack);
    if (cat) {
      const c = obj.userData.cat as THREE.Group;
      const head = c.getObjectByName('head')!;
      head.rotation.y = Math.sin(t * 3) * 0.15;
      c.position.y = Math.abs(Math.sin(t * 6)) * 0.4;
      // Paws swat forward in turn; closer = more swatting.
      const close = p ? 1 - Math.min(1, p.gap / 12) : 0;
      for (const [i, n] of ['pawL', 'pawR'].entries()) {
        const paw = c.getObjectByName(n)!;
        const k = Math.max(0, Math.sin(t * 7 + i * Math.PI));
        paw.position.set((i ? 1 : -1) * 3.6, 2.2 + k * 3 * (0.4 + close), 3.4 + k * (4 + close * 8));
      }
      head.children.filter((o) => o.name === 'pupil').forEach((pp) => (pp.scale.x = 1 + close * 2));
    } else {
      for (const w of obj.userData.wheels as THREE.Mesh[]) w.rotation.x -= dt * sim.speed * 3;
      obj.rotation.z = Math.sin(t * 20) * 0.02;
      const grass = obj.userData.grass as THREE.Group;
      for (const g of grass.children) {
        const s = g.userData.seed as number;
        const k = (t * 2.5 + s * 0.07) % 1;
        g.position.set(k * 3, Math.sin(k * Math.PI) * 1.4 + (s % 3) * 0.1, (s % 5) * 0.2 - 0.4 + k * 1.5);
      }
    }
  }

  /** Story moments: the Agency van, a saucer flyover, the Mothership, the salesman's mask. */
  private renderStory(sim: RunnerSim, dt: number) {
    const ch = sim.stage.chapter;
    const d = sim.d;
    const early = sim.d - sim.stage.runway;
    // The van rides alongside on the left for the opening lines and on breathers, then peels off ahead.
    const want = ch?.van && early < 90 ? 1.5 : 70;
    this.vanAhead += THREE.MathUtils.clamp((want - this.vanAhead) * 0.8, -7, 7) * dt;
    this.van.visible = sim.phase === 'running' && this.vanAhead > -25 && this.vanAhead < 65;
    if (this.van.visible) this.van.position.set(-5.0, 0, -(d + this.vanAhead));
    // A saucer crosses the sky at the start of the chapter.
    this.flyer.visible = !!ch?.flyover && early < 160 && sim.phase === 'running';
    if (this.flyer.visible) {
      const k = early / 160;
      this.flyer.position.set(-70 + k * 140, 26 - Math.sin(k * Math.PI) * 6, -(d + 70));
      this.flyer.rotation.y = this.time * 2;
    }
    // The Mothership hangs over the end of the street; it leaves once you've beaten the Bills.
    this.mother.visible = !!ch?.mothership && sim.phase !== 'beam';
    if (this.mother.visible) {
      const leaving = sim.boss?.won ? (sim.boss as { t?: number }).t ?? 0 : 0;
      this.mother.position.set(0, 48 + leaving * 12, -(sim.track.bossEnd + 40) + Math.max(0, d - sim.track.bossStart) * 0.3);
      this.mother.rotation.y = this.time * 0.15;
    }
    // The salesman's face comes off.
    if (this.cart && sim.boss instanceof SalesmanBoss && sim.boss.won && !this.revealed) {
      this.revealed = true;
      const s = this.cart.userData.salesman as THREE.Object3D;
      s.traverse((m) => {
        if (m instanceof THREE.Mesh && m.geometry instanceof THREE.SphereGeometry) m.visible = false;
      });
      const head = makeRevealHead();
      head.position.set(0, 1.95, 0);
      head.scale.setScalar(1.3);
      s.add(head);
    }

  }

  /** A punch: a little camera jolt forward. */
  punched() {
    this.camDip = Math.max(this.camDip, 0.06);
  }

  /** Swing the mallet. */
  swing() {
    this.swingT = 0.3;
  }

  /** Confetti and goo-free sparkle where an alien popped. */
  pop(lane: number, z: number, y: number) {
    this.sparkles.burst(new THREE.Vector3(lane * LW, y, -z), 26, '#9ff0b8', 5);
    this.sparkles.burst(new THREE.Vector3(lane * LW, y, -z), 14, '#ff9ad5', 4);
  }

  /** Something is coming down this lane: light its chevrons. */
  warnLane(lane: number) {
    this.warnUntil.set(lane, this.time + 1.6);
  }

  /** Lanes with something coming right now (for the HUD). */
  warnedLanes(): number[] {
    return [...this.warnUntil].filter(([, t]) => t > this.time).map(([l]) => l);
  }

  private renderChevrons(sim: RunnerSim) {
    for (let i = 0; i < 3; i++) {
      const lane = i - 1;
      const until = this.warnUntil.get(lane) ?? 0;
      const on = until > this.time && sim.phase === 'running';
      this.chevrons[i].forEach((m, k) => {
        m.visible = on;
        if (!on) return;
        // Pointing at you, rippling toward you.
        m.position.set(lane * LW, sim.groundH + 0.04, -(sim.d + 7 + k * 4));
        m.scale.setScalar(1.25);
        (m.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.45 * Math.max(0, Math.sin(this.time * 14 - k * 1.3));
      });
    }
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
      if (o.z + o.len < d - VIEW_BEHIND || o.z > d + VIEW_AHEAD + 40 || this.live.has(o.id)) return;
      const obj = makeObstacle(o.kind, o.len);
      if (o.vz < 0 && o.def.vehicle) {
        // Oncoming: turn it round to face you, headlights on.
        const inner = new THREE.Group();
        inner.add(...obj.children);
        inner.rotation.y = Math.PI;
        inner.position.z = -o.len;
        obj.add(inner);
        const lamp = new THREE.MeshBasicMaterial({ color: '#fff7d6' });
        const beam = new THREE.MeshBasicMaterial({ color: '#fff2b0', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false });
        for (const x of [-0.7, 0.7]) {
          const l = new THREE.Mesh(new THREE.CircleGeometry(0.17, 16), lamp);
          l.position.set(x, 0.75, 0.05);
          obj.add(l);
        }
        const cone = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 9), beam);
        cone.rotation.x = -Math.PI / 2;
        cone.position.set(0, 0.03, 4.6);
        obj.add(cone);
        obj.userData.headBeam = beam;
      }
      this.addLive(o.id, obj, 'obstacle', o);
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
    for (const c of sim.dynCoins) {
      if (c.taken || this.live.has(c.id)) continue;
      const obj = indoor ? makeCap() : makeCoin();
      obj.position.set(c.lane * LW, 0.7 + c.y, -c.z);
      this.addLive(c.id, obj, 'coin', c);
    }
    for (const p of sim.track.powers) {
      if (p.z > d + VIEW_AHEAD) break;
      if (p.z < d - 3 || p.taken || this.live.has(p.id)) continue;
      const obj = makePowerPickup(p.kind);
      obj.position.set(p.lane * LW, 0.7 + p.y, -p.z);
      this.addLive(p.id, obj, 'special', p);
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
        if (c.vz && !c.taken) l.obj.position.z = -c.z;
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
    if (u.headBeam) (u.headBeam as THREE.MeshBasicMaterial).opacity = o.warned ? 0.2 + 0.18 * (Math.sin(t * 22) > 0 ? 1 : 0) : 0.18;
    if (u.roll) (u.roll as THREE.Object3D).rotation.x += (o.vz * dt) / ((u.roll as THREE.Object3D).userData.roller ?? 0.4);
    if (u.drone) {
      const dr = u.drone as THREE.Group;
      dr.position.y = 1.8 + Math.sin(t * 5 + o.id) * 0.06;
      for (const r of dr.userData.rotors as THREE.Mesh[]) r.rotation.y += dt * 40;
    }
    if (u.key) (u.key as THREE.Mesh).rotation.z += dt * 8;
    // Nets and contracts spin as they fly at you.
    if (u.spin && !o.smashed) (u.spin as THREE.Object3D).rotation.z += dt * 7;
    if (u.ufo && !o.smashed) {
      (u.ufo as THREE.Object3D).rotation.y += dt * 3;
      (u.beam as THREE.Mesh).scale.x = (u.beam as THREE.Mesh).scale.z = 1 + Math.sin(t * 12) * 0.06;
    }
    if (u.lifting && !o.smashed && u.person) {
      // Passed it by: they go up.
      const p = u.person as THREE.Object3D;
      p.position.y = o.cleared ? p.position.y + dt * 3 : 0.9 + Math.sin(t * 3 + o.id) * 0.12;
      p.rotation.z = Math.sin(t * 2 + o.id) * 0.3;
    }
    const walker = (u.alien as THREE.Object3D | undefined)?.userData.walker as THREE.Object3D | undefined;
    if (walker) {
      play(walker, o.hit ? 'die' : 'walk', 1.4);
      (walker.userData.mixer as THREE.AnimationMixer).update(dt);
    }
    if (u.alien && !o.smashed && !walker) {
      const a = u.alien as THREE.Object3D;
      a.position.y = Math.abs(Math.sin(t * 9 + o.id)) * 0.06;
      a.rotation.y = Math.sin(t * 2 + o.id) * 0.2;
    }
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
    } else if (o.smashed && (o.def.alien || o.def.rescue)) {
      l.goneT += dt;
      if (o.def.rescue) {
        // Pulled out: the neighbour drops to the road and the beam snaps off.
        if (person) person.position.y = Math.max(0, person.position.y - dt * 6);
        const beam = u.beam as THREE.Mesh | undefined;
        if (beam) beam.visible = false;
        const ufo = u.ufo as THREE.Object3D | undefined;
        if (ufo) ufo.position.y += dt * 8;
      } else if (o.kind === 'beam') {
        // Bounced back: the saucer spins off and up.
        const ufo = u.ufo as THREE.Object3D;
        ufo.position.y += dt * 9;
        ufo.rotation.z += dt * 8;
        (u.beam as THREE.Mesh).visible = false;
      } else {
        // Popped like a party balloon.
        const k = l.goneT;
        const sc = k < 0.1 ? 1 + k * 4 : Math.max(0, 1.4 - (k - 0.1) * 6);
        l.obj.scale.setScalar(sc);
        l.obj.position.y = o.base + k * 2;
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
    } else if (o.hit && u.alien) {
      // Bumped into you: it falls flat, antennae twitching.
      l.goneT += dt;
      const a = u.alien as THREE.Object3D;
      a.rotation.x = Math.max(-Math.PI / 2, a.rotation.x - dt * 7);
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
    if (this.tvScreen && b && !(b instanceof SalesmanBoss)) {
      const sb = b as TvBoss | JumboBoss | FridgeBoss | BillsBoss;
      this.tvScreen.draw(sb.screen, sb.glitch, b.hp, b.maxHp);
    }
    const body = this.tv;
    if (body) {
      body.visible = !!b && !(b instanceof SalesmanBoss) && !(b instanceof JumboBoss);
      if (b instanceof TvBoss) {
        body.position.set(b.x, 0, -(sim.d + b.gap));
        body.rotation.z = b.glitch * Math.sin(this.time * 60) * 0.05;
        const light = body.userData.light as THREE.PointLight | undefined;
        if (light) light.intensity = b.screen ? 120 : 0;
      } else if (b instanceof FridgeBoss) {
        body.position.set(b.x, 0, -(sim.d + b.gap));
        // The door swings toward its side.
        (body.userData.hinge as THREE.Group).position.x = b.doorSide > 0 ? 1.0 : -1.0;
        (body.userData.hinge as THREE.Group).children.forEach((c) => (c.position.x = (b.doorSide > 0 ? -1 : 1) * Math.abs(c.position.x)));
        (body.userData.hinge as THREE.Group).rotation.y = b.doorSide * b.door * 1.45;
        const res = body.userData.resident as THREE.Object3D | undefined;
        if (res) {
          res.visible = b.won;
          res.rotation.z = Math.sin(this.time * 4) * 0.2;
        }
      } else if (b instanceof BillsBoss) {
        body.position.set(b.x, 0.6 + Math.abs(Math.sin(this.time * 7)) * 0.15, -sim.d + b.behind);
        // Chasing from behind they face your back; paid off and ahead of you, they turn round.
        body.rotation.y = b.behind < 0 ? Math.PI : 0;
        body.visible = b.behind < 40;
      }
    }
    // The Jumbotron's screen rides on its truck.
    if (b instanceof JumboBoss && b.truck && this.tvScreen) {
      const live = this.live.get(b.truck.id);
      const scr = live?.obj.getObjectByName('jumboScreen') as THREE.Mesh | undefined;
      if (scr && !(scr.material as THREE.MeshStandardMaterial).emissiveMap) {
        scr.material = std('#fff', 0.2, { map: this.tvScreen.texture, emissive: '#ffffff', emissiveMap: this.tvScreen.texture, emissiveIntensity: 1 });
      }
    }
    // The Fridge's icy lane.
    if (!this.ice) {
      this.ice = new THREE.Mesh(new THREE.PlaneGeometry(LW - 0.1, 60), new THREE.MeshPhysicalMaterial({ color: '#bfe8ff', roughness: 0.02, transparent: true, opacity: 0.55, clearcoat: 1 }));
      this.ice.rotation.x = -Math.PI / 2;
      this.scene.add(this.ice);
    }
    this.ice.visible = sim.icedLane !== null;
    if (sim.icedLane !== null) this.ice.position.set(sim.icedLane * LW, 0.03, -(sim.d + 25));
  }

  /** The chaser closes in after a stumble and falls back with clean running. */
  private renderChaser(sim: RunnerSim, dt: number) {
    const c = this.chaser;
    if (!c) return;
    const outdoor = sim.stage.setting === 'outdoor';
    const far = outdoor ? 16 : 20;
    // Hang further back while you're up on the roofs, so it never fills the bottom of the view.
    const near = (outdoor ? 2.2 : 4.4) + sim.groundH * 2.2;
    const want = sim.caughtT > 0 ? (outdoor ? 0.6 : 2.2) : sim.chase > 0 ? near + (far - near) * (1 - sim.chase) : 40;
    // Bursts in fast from behind the camera, then hangs on; drifts back as the chase cools.
    const rate = want < this.chaserBack ? (sim.caughtT > 0 ? 12 : 7) : 1.5;
    this.chaserBack += (want - this.chaserBack) * Math.min(1, dt * rate);
    // Half a lane to the side (outdoors) so it never hides the runner.
    const side = outdoor && sim.caughtT <= 0 ? (sim.x <= 0 ? 1.25 : -1.25) : 0;
    this.chaserX += (sim.x + side - this.chaserX) * Math.min(1, dt * 4);
    c.visible = this.chaserBack < 30 && sim.phase !== 'beam' && !(sim.boss instanceof BillsBoss && !sim.boss.done);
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
      if (b.kind !== 'salesman' && b.kind !== 'jumbotron' && this.tv?.visible) push(-2, this.tv.position.x, b.kind === 'bills' ? 5 : 4.6, -this.tv.position.z, b.say, true);
      if (b instanceof JumboBoss && b.truck) push(-3, b.truck.x, 6.2, b.truck.z, b.say, true);
    }
    return out;
  }

  render(sim: RunnerSim, dt: number, paused: boolean) {
    if (!paused) this.time += dt;
    this.ensureStage(sim);
    if (!paused) {
      this.syncItems(sim, dt);
      this.sparkles.update(dt);
      this.env?.update?.(sim.d, this.time, dt);
    }
    this.renderBosses(sim);
    this.renderChaser(sim, paused ? 0 : dt);
    this.renderStory(sim, paused ? 0 : dt);
    this.renderMoments(sim, paused ? 0 : dt);
    this.renderChevrons(sim);
    const d = sim.d;

    // Runner.
    const r = this.runner.root;
    let scale = 1;
    let lift = 0;
    let spin = 0;
    if (sim.phase === 'beam' && this.beamT >= 0 && !paused) this.beamT += dt;
    // The pet door swings as you run through it.
    const door = this.env?.group.getObjectByName('petDoor');
    if (door) {
      const flap = door.userData.flap as THREE.Mesh;
      const past = d - (sim.track.length + 3);
      flap.rotation.x = past > -1.5 && past < 6 ? -Math.min(1.2, Math.max(0, (past + 1.5) * 0.6)) : flap.rotation.x * 0.9;
    }
    // Shrink: you keep running at your front door and the shrink ray takes you down to pet-door size.
    let shrink = 1;
    if (sim.phase === 'beam' && sim.transition === 'shrink') {
      shrink = 1 - 0.88 * THREE.MathUtils.smoothstep(sim.transitionProgress, 0.12, 0.8);
      scale = shrink;
      const fd = this.moments.getObjectByName('frontDoor');
      const flap = fd?.userData.flap as THREE.Mesh | undefined;
      if (flap) flap.rotation.x = -Math.min(1.3, Math.max(0, (sim.transitionProgress - 0.9) * 14));
    }
    this.ufo.visible = false;
    void spin;
    void lift;
    // Through a door (in or out) the screen dips to dark and comes back up on the other side.
    const doorDip = sim.phase === 'beam' && sim.transition !== 'walk' ? THREE.MathUtils.smoothstep(sim.transitionProgress, 0.86, 1) : 0;
    if (!paused) this.wipe = Math.max(doorDip, this.wipe - dt * 2.2);
    r.position.set(sim.x, sim.y + lift, -d);
    // Squash on a hit (the bump), stretch in the air.
    if (!paused) this.kick = Math.max(0, this.kick - dt * 3);
    const air = sim.grounded ? 0 : Math.min(1, Math.abs(sim.vy) / 12);
    r.scale.set(scale * (1 + this.kick * 0.15 - air * 0.04), scale * (1 - this.kick * 0.18 + air * 0.06), scale);
    // Lean into lane changes (roll) and look where you're going (yaw).
    const lean = THREE.MathUtils.clamp(-sim.lateralV * 0.015, -0.14, 0.14);
    this.roll += (lean - this.roll) * Math.min(1, dt * 12);
    r.rotation.y = spin + THREE.MathUtils.clamp(-sim.lateralV * 0.02, -0.25, 0.25);
    r.rotation.x = this.kick * 0.25;
    r.rotation.z = this.roll;
    if (!paused) {
      this.runner.animate(dt, {
        arms: sim.phase === 'running' ? sim.arms : null,
        punch: sim.time - sim.lastPunchT,
        gliding: sim.gliding,
        speed: sim.phase === 'running' || sim.phase === 'beam' ? sim.speed : 0,
        grounded: sim.grounded || sim.phase === 'countdown',
        crouching: sim.crouching,
        vy: sim.vy,
        grinding: sim.grinding,
        stumble: sim.stumbleT / TUNE.stumble,
      });
      if (sim.grinding && Math.random() < 0.7) this.sparkles.burst(new THREE.Vector3(sim.x, sim.y + 0.05, -d + 0.2), 2, '#ffb347', 2.5);
    }
    r.visible = !(sim.invulnT > 0 && Math.floor(this.time * 16) % 3 === 0);
    // The active power-up, worn or ridden (boxing gloves go on your hands).
    if (this.gearKind !== sim.power) {
      if (this.gear) r.remove(this.gear);
      for (const gl of this.gloves) gl.parent?.remove(gl);
      this.gloves = [];
      this.gear = sim.power && sim.power !== 'gloves' ? makePowerGear(sim.power) : null;
      if (sim.power === 'gloves') {
        for (const h of this.runner.hands) {
          const gl = makeGloves(true);
          gl.scale.setScalar(0.62);
          h.add(gl);
          this.gloves.push(gl);
        }
      }
      this.gearKind = sim.power;
      if (this.gear) r.add(this.gear);
    }
    if (this.gear && sim.power === 'umbrella') this.gear.rotation.y = this.time * 2;
    const swing = this.gear?.userData.swing as THREE.Object3D | undefined;
    if (swing) {
      this.swingT = Math.max(0, this.swingT - dt);
      const k = this.swingT > 0 ? Math.sin((1 - this.swingT / 0.3) * Math.PI) : 0;
      swing.rotation.x = 0.4 - k * 2.4;
    }
    (this.boostGlow.material as THREE.MeshBasicMaterial).opacity = sim.boosting ? 0.1 + 0.05 * Math.sin(this.time * 18) : 0;
    this.boostGlow.position.y = sim.crouching ? 0.5 : 0.95;

    // Camera: behind and above; wider in portrait, while beaming, in boss fights and at speed.
    const beaming = sim.phase === 'beam' ? THREE.MathUtils.smoothstep(this.beamT, 0, 1.2) : 0;
    const bossBack = sim.boss && !sim.boss.done ? 1.2 : 0;
    // Pull back a little as the pace builds, so there's time to read the track at minute 15.
    const paceBack = (sim.paceMult - 1) * 4;
    // Chased: pull back and up so you can see what's behind you.
    if (!paused) this.pursuitK += ((sim.pursuit ? 1 : 0) - this.pursuitK) * Math.min(1, dt * 1.5);
    const chaseBack = THREE.MathUtils.smoothstep(this.pursuitK, 0, 1);
    const cs = 0.15 + 0.85 * shrink;
    const back = ((this.portrait ? 7.8 : 6.4) + bossBack + paceBack + chaseBack * 4.5) * cs + (sim.transition === 'shrink' ? 0 : beaming * 5);
    const up = ((this.portrait ? 3.9 : 3.2) + bossBack * 0.4 + paceBack * 0.25 + chaseBack * 1.6) * cs + (sim.transition === 'shrink' ? 0 : beaming * 1.5);
    // Follow the surface you're on (roofs) more than the jump arc, so jumps still read as jumps.
    if (!paused) this.camDip = Math.max(0, this.camDip - dt * 1.6);
    const surfaceY = sim.grounded ? sim.y : Math.min(sim.y, sim.groundH + 1);
    const target = new THREE.Vector3(sim.x * 0.6 + sim.lane * LW * 0.1, up + surfaceY * 0.85 + (sim.y - surfaceY) * 0.35 + lift * 0.5 - this.camDip, -d + back);
    const look = new THREE.Vector3(sim.x * 0.7 + sim.lane * LW * 0.15, 1.3 * cs + surfaceY * 0.85 + (sim.y - surfaceY) * 0.3 + lift * 0.5 - this.camDip * 0.5, -d - 9 * cs);
    if (this.camPos.lengthSq() === 0 || Math.abs(this.camPos.z - target.z) > 30) {
      this.camPos.copy(target);
      this.camLook.copy(look);
    }
    // Steady camera: height and distance follow briskly, sideways it glides (no jolt on lane changes).
    const k = Math.min(1, dt * 9);
    const kx = Math.min(1, dt * 4);
    this.camPos.set(this.camPos.x + (target.x - this.camPos.x) * kx, this.camPos.y + (target.y - this.camPos.y) * k, this.camPos.z + (target.z - this.camPos.z) * k);
    this.camLook.set(this.camLook.x + (look.x - this.camLook.x) * kx, this.camLook.y + (look.y - this.camLook.y) * k, this.camLook.z + (look.z - this.camLook.z) * k);
    this.camera.position.copy(this.camPos);
    if (this.shake > 0 && !paused) {
      this.shake = Math.max(0, this.shake - dt);
      const a = this.shake * 0.7;
      this.camera.position.x += (Math.random() - 0.5) * a;
      this.camera.position.y += (Math.random() - 0.5) * a;
    }
    this.camera.lookAt(this.camLook);
    this.sky.position.copy(this.camera.position);
    const baseFov = this.portrait ? 78 : 62;
    const speedOver = Math.max(0, sim.speed / sim.stage.baseSpeed - 1);
    const want = baseFov + (sim.boosting ? 12 : 0) + Math.min(10, speedOver * 14) + (sim.gliding ? 6 : 0);
    if (Math.abs(this.camera.fov - want) > 0.05) {
      this.camera.fov += (want - this.camera.fov) * Math.min(1, dt * 4);
      this.camera.updateProjectionMatrix();
    }

    // Shadow camera follows the runner.
    const indoor = sim.stage.setting === 'indoor';
    if (indoor) this.sun.position.set(sim.x + 30, 45, -d);
    else this.sun.position.set(sim.x, 0, -d - 14).addScaledVector(this.sunDir, 45);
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

  /** 0..1 dark wipe for going through a door. */
  get doorWipe() {
    return this.wipe;
  }
}
