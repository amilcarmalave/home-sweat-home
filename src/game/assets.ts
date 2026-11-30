import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

/**
 * CC0 models (Kenney, see public/models/CREDITS.md), preloaded at start. Everything
 * that uses them falls back to the hand-built meshes if a model isn't loaded, so the
 * game always runs.
 */

const BASE = `${import.meta.env.BASE_URL}models/`;

export const MODELS = {
  cars: ['sedan', 'hatchback-sports', 'suv', 'taxi', 'police', 'van', 'delivery', 'delivery-flat', 'truck', 'truck-flat', 'garbage-truck', 'ambulance'],
  suburban: [...'abcdefghijklmnopqrstu'].map((c) => `building-type-${c}`).concat(['tree-large', 'tree-small', 'planter', 'fence-1x3', 'driveway-long']),
  commercial: [...'abcdefghijklmn'].flatMap((c) => [`building-${c}`, `low-detail-building-${c}`]).concat(['building-skyscraper-a', 'building-skyscraper-b', 'building-skyscraper-c', 'building-skyscraper-d', 'building-skyscraper-e', 'detail-awning', 'detail-awning-wide', 'detail-parasol-a']),
  furniture: ['loungeSofa', 'loungeSofaLong', 'loungeDesignSofa', 'lampRoundFloor', 'lampSquareFloor', 'bookcaseOpen', 'bookcaseClosedWide', 'pottedPlant', 'plantSmall1', 'tableCoffee', 'televisionModern', 'rugRectangle', 'books', 'cardboardBoxClosed', 'trashcan', 'kitchenCabinet', 'kitchenCabinetUpper', 'kitchenFridgeLarge', 'kitchenStove', 'kitchenSink', 'kitchenCoffeeMachine', 'kitchenMicrowave', 'toaster', 'kitchenBlender', 'chair', 'table', 'sideTable', 'speaker', 'radio', 'pillow', 'pillowLong', 'bear'],
  food: ['orange', 'apple', 'mug', 'cup-coffee', 'bowl-cereal', 'carton', 'banana', 'donut-sprinkles', 'pizza-box', 'cookie-chocolate', 'soda-bottle'],
  characters: ['character-alien', 'character-male-a', 'character-male-b', 'character-male-c', 'character-male-d', 'character-male-e', 'character-female-a', 'character-female-b', 'character-female-c', 'character-female-d', 'character-female-e', 'character-worker'],
} as const;

interface Loaded {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  /** Untransformed bounding box. */
  box: THREE.Box3;
}

const store = new Map<string, Loaded>();
let ready = false;

export const assetsReady = () => ready;

/** Load every model (in parallel). Resolves even if some fail. */
export async function preloadModels(onProgress?: (done: number, total: number) => void): Promise<void> {
  const loader = new GLTFLoader();
  const all = Object.entries(MODELS).flatMap(([kit, names]) => names.map((n) => `${kit}/${n}`));
  let done = 0;
  await Promise.all(
    all.map(
      (key) =>
        new Promise<void>((resolve) => {
          loader.load(
            `${BASE}${key}.glb`,
            (g) => {
              g.scene.traverse((o) => {
                if (o instanceof THREE.Mesh) {
                  o.castShadow = true;
                  o.receiveShadow = true;
                }
              });
              store.set(key, { scene: g.scene, animations: g.animations, box: new THREE.Box3().setFromObject(g.scene) });
              onProgress?.(++done, all.length);
              resolve();
            },
            undefined,
            () => {
              onProgress?.(++done, all.length);
              resolve();
            },
          );
        }),
    ),
  );
  ready = store.size > 0;
}

export const hasModel = (key: string) => store.has(key);

export interface Fit {
  /** Target size along x (width), y (height), z (length), m. Missing axes scale uniformly. */
  w?: number;
  h?: number;
  len?: number;
  /** Stretch to all given axes instead of keeping proportions. */
  stretch?: boolean;
  /** Turn the model (radians) before fitting; Kenney vehicles face +z. */
  rotateY?: number;
  /** Where the origin goes: 'rear' = near edge at z=0 extending to −z (obstacles), 'center' = centred on the floor. */
  anchor?: 'rear' | 'center';
}

/**
 * A copy of a model fitted into a box: scaled, standing on y=0, and anchored the way
 * the game's meshes are (rear at z=0, extending toward −z, or centred).
 */
export function model(key: string, fit: Fit = {}): THREE.Group | null {
  const m = store.get(key);
  if (!m) return null;
  const skinned = m.animations.length > 0;
  const inner = (skinned ? cloneSkinned(m.scene) : m.scene.clone(true)) as THREE.Group;
  inner.rotation.y = fit.rotateY ?? 0;
  inner.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner);
  const size = box.getSize(new THREE.Vector3());
  const sx = fit.w ? fit.w / size.x : NaN;
  const sy = fit.h ? fit.h / size.y : NaN;
  const sz = fit.len ? fit.len / size.z : NaN;
  const given = [sx, sy, sz].filter((v) => !Number.isNaN(v));
  const uni = given.length ? Math.min(...given) : 1;
  const scale = fit.stretch ? new THREE.Vector3(Number.isNaN(sx) ? uni : sx, Number.isNaN(sy) ? uni : sy, Number.isNaN(sz) ? uni : sz) : new THREE.Vector3(uni, uni, uni);
  const g = new THREE.Group();
  inner.scale.multiply(scale);
  inner.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(inner);
  const c = b2.getCenter(new THREE.Vector3());
  inner.position.x -= c.x;
  inner.position.y -= b2.min.y;
  inner.position.z -= (fit.anchor ?? 'rear') === 'rear' ? b2.max.z : c.z;
  g.add(inner);
  if (skinned) {
    const mixer = new THREE.AnimationMixer(inner);
    g.userData.mixer = mixer;
    g.userData.clips = m.animations;
  }
  return g;
}

/** Play a named clip on a model made by model() (characters). */
export function play(obj: THREE.Object3D, name: string, speed = 1): void {
  const mixer = obj.userData.mixer as THREE.AnimationMixer | undefined;
  const clips = obj.userData.clips as THREE.AnimationClip[] | undefined;
  const clip = clips?.find((c) => c.name === name);
  if (!mixer || !clip) return;
  const prev = obj.userData.action as THREE.AnimationAction | undefined;
  if (prev?.getClip() === clip) return;
  const a = mixer.clipAction(clip);
  a.timeScale = speed;
  a.reset().fadeIn(0.15).play();
  prev?.fadeOut(0.15);
  obj.userData.action = a;
}

export function pick<T>(list: readonly T[], seed: number): T {
  return list[Math.abs(Math.floor(seed)) % list.length];
}
