# Tracking Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Set up the Home Sweat Home repo and build the webcam tracking test page (calibration, live move detection, latency readout, move recording). This is the gate before any game code.

**Architecture:** A Vite + TypeScript multi-page static site. Pure, unit-tested tracking logic (`src/tracking/*`) turns MediaPipe pose landmarks into the game-agnostic controller contract (`src/input/types.ts`). A thin browser layer (`poseSource.ts`, `tracking.html`) wires webcam → MediaPipe → detector → on-screen readouts. Keyboard controller implements the same contract for development.

**Tech Stack:** TypeScript 5, Vite 6, Vitest 3 (jsdom for DOM tests), `@mediapipe/tasks-vision` (pin exact latest 0.10.x at install), GitHub Actions → GitHub Pages. Node 24 is installed locally.

**Spec:** `docs/superpowers/specs/2026-11-29-home-sweat-home-design.md` (sections 5.2, 5.3, 6 step 1, 8).

## Global Constraints

- Everything runs in the browser on the player's device; camera frames are processed in memory and never recorded as video or sent anywhere. (Recordings contain landmark numbers only, and only when the user presses Record.)
- Static hosting only (GitHub Pages); no server code. Vite `base: './'` so it works under a Pages sub-path.
- Target Chrome/Edge desktop on Windows.
- All detection thresholds are relative to the player's calibrated body size (torso length / shoulder width), never absolute pixels.
- Mirror mapping: in `PoseFrame`, `x` is already mirrored, so the player stepping to *their* left makes `laneX` negative (screen left).
- Latency target: capture → action ≤ 120 ms, shown live on the test page.
- Jump triggers on takeoff, not apex.
- Original content only; no assets or names from existing games.
- Commits end with: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`

## Review Focus

1. **Camera unavailable** (permission denied, camera in use by another app, no camera): the page shows a plain-language message and a Retry button, not a blank page. Test in Task 6.
2. **Second person or a glitch teleports the skeleton** for a frame or two: `laneX` must not jump lanes. A hip-x change > 0.5 frame width is ignored unless it lasts 3 consecutive frames. Test in Task 3.
3. **Low frame rate** (browser picks the integrated GPU, about 15 fps): jumps still fire exactly once, because velocity uses timestamps, not frame counts. Test in Task 4.
4. **Player drifts closer or farther after calibration:** standing still at 1.2× scale must not read as a crouch or a jump. Crouch uses the leg/torso ratio, not absolute hip height. Test in Task 3.
5. **Time gap** (tab hidden, then shown again; a frame gap > 250 ms): no fake jump from the velocity spike. Motion history resets. Test in Task 4.

---

## File Structure

```
package.json, tsconfig.json, vite.config.ts, vitest.config.ts, .gitignore, README.md
index.html                      # landing page: title + link to tracking test
tracking.html                   # tracking test page shell
.github/workflows/deploy.yml    # test + build + deploy to Pages
src/input/types.ts              # controller contract (ControllerState, ActionEvent, Controller)
src/input/keyboard.ts           # KeyboardController
src/tracking/pose.ts            # Landmark, PoseFrame, LM indices, geometry helpers
src/tracking/calibration.ts     # computeCalibration
src/tracking/config.ts          # DetectorConfig + DEFAULT_CONFIG
src/tracking/posture.ts         # readPosture (stateless per-frame posture)
src/tracking/motion.ts          # MotionTracker (jump, runPace; time-based)
src/tracking/detector.ts        # PoseActionDetector: posture + motion + smoothing → ControllerState
src/tracking/recording.ts       # Recording format, replay(), summarize
src/tracking/poseSource.ts      # webcam + MediaPipe wrapper, toPoseFrame, describeCameraError
src/tracking-page/main.ts       # test page UI wiring
src/tracking-page/overlay.ts    # skeleton drawing
src/tracking-page/style.css
tests/helpers/poseBuilder.ts    # synthetic pose generator for tests
tests/**/*.test.ts
tests/fixtures/recordings/      # owner-recorded moves (JSON), added in Task 9
```

---

### Task 1: Project scaffold, controller contract, keyboard controller

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `.gitignore`, `README.md`, `index.html`, `tracking.html` (placeholder body), `.github/workflows/deploy.yml`, `src/input/types.ts`, `src/input/keyboard.ts`
- Test: `tests/input/keyboard.test.ts`

**Interfaces:**
- Produces (`src/input/types.ts`):
  ```ts
  export type ActionEvent =
    | { type: 'jump'; big: boolean; t: number }
    | { type: 'dive'; t: number };
  export interface ControllerState {
    laneX: number;        // -1..+1, continuous; negative = player's left
    crouch: boolean;
    dive: boolean;        // held while in dive posture
    armsUp: boolean;
    runPace: number;      // 0..1
    tracked: boolean;
    confidence: number;   // 0..1
    events: ActionEvent[]; // events since the previous poll
  }
  export interface Controller { readonly id: string; poll(now: number): ControllerState; dispose(): void; }
  export const IDLE_STATE: Readonly<Omit<ControllerState, 'events'>>; // laneX 0, all false, runPace 0, tracked true, confidence 1
  ```
- Produces (`src/input/keyboard.ts`): `class KeyboardController implements Controller { constructor(target: EventTarget = window, id = 'keyboard') }`
  Key map: ArrowLeft/ArrowRight held → laneX −1/+1 (both or neither → 0); ArrowUp or Space press → `jump` (big: false); `KeyB` press → `jump` (big: true); ArrowDown held → crouch; `KeyZ` held → dive (press also emits a `dive` event); `KeyA` held → armsUp; `KeyR` held → runPace 1, else 0. Always tracked, confidence 1. Key auto-repeat (`event.repeat`) must not emit extra events.

- [ ] **Step 1: Scaffold.** `git init`, `npm init -y`, then `npm i -D typescript vite vitest jsdom @types/node` and `npm i three @mediapipe/tasks-vision` with exact versions saved (`--save-exact`). Scripts: `dev` = `vite`, `build` = `tsc --noEmit && vite build`, `test` = `vitest run`. `vite.config.ts`: `base: './'`, multi-page input `{ main: 'index.html', tracking: 'tracking.html' }`. `vitest.config.ts`: `environment: 'jsdom'`, `include: ['tests/**/*.test.ts']`. `tsconfig`: strict, `target ES2022`, `moduleResolution bundler`. `.gitignore`: `node_modules`, `dist`. `index.html`: the title "Home Sweat Home" and a link to `tracking.html`. README: one paragraph on the project, plus `npm run dev` / `npm test`.
- [ ] **Step 2: Deploy workflow.** `.github/workflows/deploy.yml` triggers on push to `main` and `workflow_dispatch`, with permissions `pages: write, id-token: write, contents: read`. Steps: `actions/checkout@v4` → `actions/setup-node@v4` (node 24, cache npm) → `npm ci` → `npm test` → `npm run build` → `actions/upload-pages-artifact@v3` (path `dist`) → a deploy job with `actions/deploy-pages@v4`.
- [ ] **Step 3: Write the failing tests** in `tests/input/keyboard.test.ts`. Dispatch `KeyboardEvent`s on a fresh `EventTarget`:
  ```ts
  test('arrow keys set laneX', ...)        // keydown ArrowLeft → poll().laneX === -1; keyup → 0; Right → 1; both held → 0
  test('space emits one jump per press', ...) // keydown Space, keydown Space{repeat:true} → events == [{type:'jump', big:false, t}]; next poll events == []
  test('KeyB emits big jump', ...)          // events[0] matches {type:'jump', big:true}
  test('held states', ...)                  // ArrowDown → crouch true; KeyZ → dive true and one 'dive' event; KeyA → armsUp; KeyR → runPace 1
  test('dispose removes listeners', ...)    // after dispose, keydown ArrowLeft → laneX 0
  ```
- [ ] **Step 4: Run** `npm test`. Expected: FAIL, because `KeyboardController` doesn't exist yet.
- [ ] **Step 5: Implement** `src/input/types.ts` and `src/input/keyboard.ts` per the Interfaces above.
- [ ] **Step 6: Run** `npm test` and `npm run build`. Expected: all tests pass; the build writes `dist/index.html` and `dist/tracking.html`.
- [ ] **Step 7: Commit.** `git add -A && git commit -m "chore: scaffold project, controller contract, keyboard controller"`

---

### Task 2: Pose model, test pose builder, calibration

**Files:**
- Create: `src/tracking/pose.ts`, `src/tracking/calibration.ts`, `tests/helpers/poseBuilder.ts`
- Test: `tests/tracking/calibration.test.ts`

**Interfaces:**
- Produces (`src/tracking/pose.ts`):
  ```ts
  export interface Landmark { x: number; y: number; z: number; visibility: number } // normalized 0..1, y down, x mirrored
  export interface PoseFrame { t: number; captureT: number; landmarks: Landmark[] } // 33 MediaPipe landmarks; t = ms when result ready, captureT = ms frame captured (performance.now clock)
  export const LM = { NOSE: 0, L_SHOULDER: 11, R_SHOULDER: 12, L_WRIST: 15, R_WRIST: 16, L_HIP: 23, R_HIP: 24, L_KNEE: 25, R_KNEE: 26, L_ANKLE: 27, R_ANKLE: 28 } as const;
  export const KEY_LANDMARKS: readonly number[]; // shoulders, hips, knees, ankles
  export function mid(a: Landmark, b: Landmark): { x: number; y: number };
  export function hipCenter(f: PoseFrame): { x: number; y: number };
  export function shoulderCenter(f: PoseFrame): { x: number; y: number };
  export function ankleCenter(f: PoseFrame): { x: number; y: number };
  export function torsoLength(f: PoseFrame): number;   // distance shoulderCenter→hipCenter
  export function keyVisibility(f: PoseFrame): number; // min visibility over KEY_LANDMARKS
  ```
- Produces (`src/tracking/calibration.ts`):
  ```ts
  export interface Calibration { centerX: number; hipY: number; kneeY: number; ankleY: number; torsoLen: number; shoulderWidth: number; legRatio: number } // legRatio = (ankleY - hipY) / torsoLen
  export type CalibrationResult = { ok: true; calibration: Calibration } | { ok: false; reason: 'not-enough-frames' | 'body-not-visible' | 'moving' };
  export function computeCalibration(frames: PoseFrame[]): CalibrationResult;
  ```
  Rules: needs ≥ 30 frames, else `not-enough-frames`. Needs `keyVisibility ≥ 0.5` in ≥ 90 % of frames, else `body-not-visible`. If the standard deviation of hip-center y or x is > 0.05 × median torsoLen → `moving`. Values are medians over the visible frames.
- Produces (`tests/helpers/poseBuilder.ts`): `standing(opts?)`, `crouching(opts?)`, `prone(opts?)`, `squatThrust(opts?)`, `armsUp(base)`, `kneeLift(base, side: 'L'|'R')`, `shift(base, dx, dy)`, `scaleAbout(base, s, cx = 0.5, cy = 0.5)`, `hidden(base, indices?)`, and `seq(poses: Landmark[][], fps: number, t0 = 0): PoseFrame[]` (sets `captureT = t` and `t = captureT + 30`). Every function returns 33 landmarks at visibility 1; unlisted landmarks copy their nearest listed neighbor. Standing reference (centerX 0.5): nose y .15; shoulders y .25, x .5±.06; wrists y .48, x .5±.08; hips y .50, x .5±.04; knees y .68; ankles y .86. That gives torsoLen .25 and legRatio 1.44. Crouching: shoulders y .42, hips .65, knees .72, ankles .86. Prone: shoulder center (.35, .80), hip center (.60, .82), ankles (.85, .84). Squat thrust: hips y .70, knees .75, wrists y .85, shoulders .55. `armsUp(base)` puts both wrists at y .05. `kneeLift(base, side)` puts that knee at y .55.

- [ ] **Step 1: Write the failing tests:**
  ```ts
  test('standing still → ok with expected values')   // seq(Array(40).fill(standing()), 30): centerX≈.5, hipY≈.5, torsoLen≈.25, shoulderWidth≈.12, legRatio≈1.44 (toBeCloseTo, 2)
  test('fewer than 30 frames → not-enough-frames')
  test('ankles hidden in most frames → body-not-visible')  // hidden(standing(), [LM.L_ANKLE, LM.R_ANKLE])
  test('swaying → moving')                                 // alternate shift(standing(), ±0.03, 0)
  test('calibration is distance-invariant in legRatio')    // scaleAbout(standing(), 1.2) → legRatio≈1.44
  ```
- [ ] **Step 2: Run** `npm test`. Expected: FAIL (modules missing).
- [ ] **Step 3: Implement** `pose.ts`, `calibration.ts` and `poseBuilder.ts` per the Interfaces.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(tracking): pose model and calibration"`

---

### Task 3: Posture detection and the detector shell

**Files:**
- Create: `src/tracking/config.ts`, `src/tracking/posture.ts`, `src/tracking/detector.ts`
- Test: `tests/tracking/posture.test.ts`, `tests/tracking/detector.test.ts`

**Interfaces:**
- Consumes: `PoseFrame`, helpers (Task 2); `Calibration`; `ControllerState`, `ActionEvent`, `Controller` (Task 1).
- Produces (`src/tracking/config.ts`):
  ```ts
  export interface DetectorConfig {
    laneSpanShoulders: number;   // 1.5  — hip offset of this many shoulder widths = laneX ±1
    crouchLegRatio: number;      // 0.75 — crouch when live legRatio < this × calibrated legRatio
    diveMode: 'prone' | 'squatThrust'; // 'prone'
    proneMaxTorsoAngleDeg: number;     // 35 — torso within this of horizontal
    armsUpAboveNoseTorso: number; // 0.1 — both wrists this × torsoLen above nose
    minVisibility: number;       // 0.5
    lostGraceMs: number;         // 500  — tracked stays true this long after visibility drops
    lowLossHoldMs: number;       // 1500 — if lost while crouch/dive, report dive for up to this long
    teleportFrameWidth: number;  // 0.5  — hip-x jump bigger than this is ignored...
    teleportConfirmFrames: number; // 3  — ...unless it persists this many frames
    jumpHipVelTorsoPerSec: number;   // 1.5
    jumpAnkleVelTorsoPerSec: number; // 1.0
    jumpRearmTorso: number;          // 0.05
    kneeLiftTorso: number;           // 0.2 — knee rises this × torsoLen above calibrated kneeY
    fullPaceStepsPerSec: number;     // 3.0
    paceWindowMs: number;            // 2000
    maxFrameGapMs: number;           // 250
  }
  export const DEFAULT_CONFIG: DetectorConfig;
  ```
- Produces (`src/tracking/posture.ts`):
  ```ts
  export interface PostureReading { visible: boolean; hipX: number; laneX: number; crouch: boolean; dive: boolean; armsUp: boolean; confidence: number }
  export function readPosture(f: PoseFrame, cal: Calibration, cfg: DetectorConfig): PostureReading;
  ```
  - laneX = clamp((hipX − cal.centerX) / (cfg.laneSpanShoulders × cal.shoulderWidth), −1, 1).
  - Crouch uses the *live* legRatio `(ankleY − hipY) / torsoLength(f)` < `cfg.crouchLegRatio × cal.legRatio`, and not dive.
  - Dive (prone): torso angle from horizontal ≤ `proneMaxTorsoAngleDeg`. Dive (squatThrust): the crouch leg-ratio condition holds and both wrists' y > both knees' y (dive then overrides crouch).
  - armsUp: both wrists' y < nose.y − `armsUpAboveNoseTorso × cal.torsoLen`.
  - visible = keyVisibility ≥ minVisibility. Exception: in prone mode a reading also counts as visible if shoulders + hips ≥ minVisibility (lying down often hides the ankles).
- Produces (`src/tracking/detector.ts`):
  ```ts
  export class PoseActionDetector implements Controller {
    constructor(cal: Calibration, cfg?: Partial<DetectorConfig>, id?: string);
    update(f: PoseFrame): void;          // feed every frame
    poll(now: number): ControllerState;  // returns state + events since last poll
    readonly lastCaptureT: number;       // captureT of last frame fed (for latency readout)
    dispose(): void;
  }
  ```
  This task: posture fields + tracked/grace/low-loss hold + teleport rejection + `dive` event on dive false→true. Motion fields (`runPace`, jump events) stay at 0 / none until Task 4.

- [ ] **Step 1: Write the failing posture tests:**
  ```ts
  test('standing → neutral')                     // laneX≈0, crouch/dive/armsUp false, visible true
  test('step left → negative laneX, clamped')    // shift(standing(), -0.09, 0) → laneX≈-0.5 (shoulderWidth .12×1.5=.18); shift -0.3 → -1
  test('crouch detected')                        // crouching() → crouch true, dive false
  test('closer to camera is not a crouch')       // scaleAbout(standing(), 1.2) → crouch false   [Review Focus 4]
  test('prone is dive in prone mode')            // prone() → dive true, crouch false
  test('prone with ankles hidden still visible') // hidden(prone(), ankles) → visible true, dive true
  test('squat thrust is dive only in squatThrust mode') // squatThrust(): prone mode → dive false; squatThrust mode → dive true
  test('arms up')                                // armsUp(standing()) → armsUp true
  ```
- [ ] **Step 2: Write the failing detector tests:**
  ```ts
  test('dive emits one event on entry')                  // standing×5, prone×5 → events has exactly one {type:'dive'}
  test('tracked survives short visibility flicker')      // alternate hidden/visible every 100 ms for 1 s → tracked true throughout
  test('tracked false after grace')                      // hidden for 600 ms → tracked false
  test('lost while low holds dive, then times out')      // crouching×3 then hidden: dive true at +1000 ms, tracked true; at +1600 ms tracked false, dive false
  test('single-frame teleport ignored')                  // standing×5, shift(+0.6)×1, standing×5 → laneX never > 0.1   [Review Focus 2]
  test('persistent move accepted')                       // standing×5 then shift(+0.6)×3 → laneX === 1 by the 3rd shifted frame
  ```
- [ ] **Step 3: Run** `npm test`. Expected: FAIL.
- [ ] **Step 4: Implement** `config.ts`, `posture.ts` and `detector.ts` per the Interfaces.
- [ ] **Step 5: Run** `npm test`. Expected: PASS.
- [ ] **Step 6: Commit.** `git commit -m "feat(tracking): posture detection and detector shell"`

---

### Task 4: Motion events — jump, big jump, run pace

**Files:**
- Create: `src/tracking/motion.ts`
- Modify: `src/tracking/detector.ts` (feed MotionTracker, merge outputs)
- Test: `tests/tracking/motion.test.ts`

**Interfaces:**
- Consumes: `PoseFrame`, `Calibration`, `DetectorConfig`, `ActionEvent`.
- Produces:
  ```ts
  export class MotionTracker {
    constructor(cal: Calibration, cfg: DetectorConfig);
    update(f: PoseFrame, armsUp: boolean): ActionEvent[]; // returns jump events triggered by this frame
    runPace(now: number): number;                         // 0..1
    reset(): void;
  }
  ```
  - Jump: upward hip-center velocity ≥ `jumpHipVelTorsoPerSec × cal.torsoLen` **and** upward ankle-center velocity ≥ `jumpAnkleVelTorsoPerSec × cal.torsoLen`. Velocities come from timestamps (`t` deltas), measured over the last ~100 ms of frames. Emit `{type:'jump', big: armsUp, t}` once, then disarm. Re-arm when both velocities are back under 25 % of their thresholds and the ankle center is within `jumpRearmTorso × torsoLen` of its pre-jump y.
  - Run pace: a knee lift is when a knee's y < `cal.kneeY − kneeLiftTorso × cal.torsoLen`. A *step* is a lift on the side opposite the previous lift. runPace = clamp(steps in last `paceWindowMs` / (paceWindowMs/1000) / `fullPaceStepsPerSec`, 0, 1).
  - A frame gap > `maxFrameGapMs` calls `reset()` before processing that frame.
  - Detector: `update` calls `motion.update(f, posture.armsUp)` and queues the events. `poll(now).runPace = motion.runPace(now)`. Motion is skipped while not visible.

- [ ] **Step 1: Write the failing tests.** Build the jump fixture: standing, then hips and ankles rise 0.08 over 150 ms, hang, and land over 150 ms, sampled at the given fps.
  ```ts
  test('jump at 30 fps fires exactly once, on the way up') // event t < apex time
  test('jump at 15 fps fires exactly once')                // [Review Focus 3]
  test('arms-up jump is big')                              // jump fixture built on armsUp(standing()) → big true
  test('rising from a crouch is not a jump')               // crouching → standing over 200 ms (hips rise, ankles still) → no events
  test('two jumps in a row both fire')                     // jump, 300 ms standing, jump → 2 events
  test('alternating knee lifts at 3 steps/s → runPace≈1')  // L,R,L,R... every 333 ms for 2 s → toBeCloseTo(1, 1)
  test('same knee repeatedly does not count')              // L lifts only → runPace 0
  test('pace decays to 0 after stopping')                  // after 2.1 s of standing → 0
  test('frame gap does not create a jump')                 // standing, 2 s gap, frame with hips .05 higher → no event   [Review Focus 5]
  ```
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement** `motion.ts` and wire it into `detector.ts`.
- [ ] **Step 4: Run** `npm test`. Expected: PASS (including all Task 3 tests).
- [ ] **Step 5: Commit.** `git commit -m "feat(tracking): jump and run-pace detection"`

---

### Task 5: Recording format and replay harness

**Files:**
- Create: `src/tracking/recording.ts`, `tests/fixtures/recordings/.gitkeep`
- Test: `tests/tracking/recording.test.ts`, `tests/tracking/fixtures.test.ts`

**Interfaces:**
- Consumes: `PoseFrame`, `Calibration`, `DetectorConfig`, `PoseActionDetector`.
- Produces:
  ```ts
  export type MoveLabel = 'jump' | 'bigJump' | 'crouch' | 'dive' | 'armsUp' | 'laneLeft' | 'laneRight' | 'run' | 'mixed';
  export interface Recording { version: 1; label: MoveLabel; note?: string; fps: number; calibration: Calibration; frames: PoseFrame[]; expected?: Partial<Record<keyof ReplaySummary, number>> }
  export interface ReplaySummary { jump: number; bigJump: number; dive: number; crouch: number; armsUp: number; laneLeft: number; laneRight: number; maxRunPace: number }
  export function replay(rec: Recording, cfg?: Partial<DetectorConfig>): ReplaySummary;
  export function serializeRecording(rec: Recording): string;   // JSON; numbers rounded to 4 decimals
  export function parseRecording(json: string): Recording;      // throws Error('Unsupported recording version') unless version 1
  ```
  `replay` counts rising edges: crouch false→true, armsUp false→true. Lanes snap at |laneX| ≥ 0.33; count entries into −1 / +1. `jump` counts non-big jump events and `bigJump` counts big ones. `dive` counts dive events. Polling happens once per frame at `f.t`.

- [ ] **Step 1: Write the failing tests** in `recording.test.ts`:
  ```ts
  test('serialize → parse round-trips')             // deep-equal after 4-decimal rounding
  test('parse rejects other versions')
  test('replay counts synthetic moves')             // build a Recording from poseBuilder: 1 jump, 1 crouch, step left → {jump:1, crouch:1, laneLeft:1, ...0}
  ```
  and `fixtures.test.ts`: for each `*.json` in `tests/fixtures/recordings/`, run `replay` and assert every key in `rec.expected` equals the summary value (`test.each`). With no fixtures it runs a single `test.skip('no recordings yet')`.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement** `recording.ts`.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(tracking): recording format and replay harness"`

---

### Task 6: Webcam + MediaPipe pose source

**Files:**
- Create: `src/tracking/poseSource.ts`
- Test: `tests/tracking/poseSource.test.ts` (pure functions only)

**Interfaces:**
- Consumes: `Landmark`, `PoseFrame`.
- Produces:
  ```ts
  export function toPoseFrame(raw: { x: number; y: number; z: number; visibility?: number }[], captureT: number, t: number): PoseFrame; // mirrors x → 1 - x; missing visibility → 0
  export function describeCameraError(err: unknown): { title: string; detail: string };
  export interface PoseSourceOptions { video: HTMLVideoElement; onFrame: (f: PoseFrame) => void; onNoPose?: (t: number) => void; modelUrl?: string; wasmUrl?: string }
  export interface PoseSource { readonly fps: number; readonly inferenceMs: number; stop(): void }
  export async function startPoseSource(opts: PoseSourceOptions): Promise<PoseSource>;
  ```
  - `startPoseSource`: `getUserMedia({ video: { width: 640, height: 480, frameRate: { ideal: 60 } }, audio: false })`. Create `PoseLandmarker` with `FilesetResolver.forVisionTasks(wasmUrl)`, `runningMode: 'VIDEO'`, `numPoses: 1`, delegate `'GPU'`, falling back to `'CPU'` if GPU init throws. Use `video.requestVideoFrameCallback`. `captureT` = `metadata.captureTime ?? metadata.expectedDisplayTime`; call `detectForVideo(video, metadata.mediaTime*1000)`. `t = performance.now()` after inference. `fps` and `inferenceMs` are 1-second rolling averages. Defaults: `wasmUrl = https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@<installed exact version>/wasm`; `modelUrl = https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`. Put both in exported constants.
  - `describeCameraError` maps `NotAllowedError` → title "Camera permission blocked", detail on how to allow it in the address-bar camera icon. `NotReadableError` → "Camera is busy", detail "Close other apps using the camera (Teams, Zoom, Camera app) and retry". `NotFoundError` → "No camera found". Anything else → "Couldn't start the camera" plus the error message.

- [ ] **Step 1: Write the failing tests:**
  ```ts
  test('toPoseFrame mirrors x and keeps y')            // raw x .2 → .8; y unchanged
  test('toPoseFrame defaults missing visibility to 0')
  test.each(['NotAllowedError','NotReadableError','NotFoundError'])('describeCameraError(%s) gives specific title', ...) // [Review Focus 1]
  test('describeCameraError on unknown error includes its message')
  ```
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement** `poseSource.ts`.
- [ ] **Step 4: Run** `npm test && npm run build`. Expected: PASS, and the build succeeds.
- [ ] **Step 5: Commit.** `git commit -m "feat(tracking): webcam + MediaPipe pose source"`

---

### Task 7: Tracking test page

**Files:**
- Create: `src/tracking-page/main.ts`, `src/tracking-page/overlay.ts`, `src/tracking-page/style.css`
- Modify: `tracking.html`
- Create: `.claude/launch.json` (dev server config `{"name":"dev","runtimeExecutable":"npm","runtimeArgs":["run","dev"],"port":5173}`)

**Interfaces:**
- Consumes: `startPoseSource`, `describeCameraError`, `computeCalibration`, `PoseActionDetector`, `DEFAULT_CONFIG`, `serializeRecording`, `Recording`, `MoveLabel`.
- Produces: `drawSkeleton(ctx: CanvasRenderingContext2D, f: PoseFrame, w: number, h: number): void` in `overlay.ts`.

Page behavior (the copy below is fixed; layout is the builder's call):
- **Start screen:** a "Start camera" button, plus the note "Stand 2–3 m back so your whole body — head to feet — is visible. Video stays on this computer." On error: show `describeCameraError` title and detail, plus a "Retry" button.
- **Live view:** mirrored video with the skeleton overlay on a canvas.
- **Calibration:** a "Calibrate" button → 3-second countdown ("Get in position…") → collect 5 s of frames → `computeCalibration`. Failure messages: `body-not-visible` → "Step back until your head and feet are both in view." `moving` → "Hold still during calibration." `not-enough-frames` → "Camera too slow — try again." On success, create the `PoseActionDetector`.
- **Readout panel** (updates every frame):
  - laneX as a slider-style bar plus snapped lane (Left/Center/Right)
  - crouch / dive / armsUp / tracked indicators that light up
  - runPace bar
  - an event log of the last 10 jump/dive events with timestamps; each new event flashes the panel
- **Performance panel:** camera fps, inference ms, and **latency ms** = rolling median over 1 s of (`performance.now()` at poll − `detector.lastCaptureT`). Green ≤ 120, amber ≤ 180, red above. Small print: "Measures camera capture → detection. Screen display adds ~10–20 ms."
- **Dive mode toggle:** Prone / Squat thrust. It recreates the detector with the same calibration.
- **Recording:** a label dropdown (`MoveLabel` values), an optional note, and "Record" / "Stop & download". The download file is `hsh-<label>-<yyyymmdd-hhmmss>.json`, built with `serializeRecording`, including the calibration and fps. The `expected` field is left empty for the owner to fill in.
- **Keyboard fallback:** if the camera fails, a link "Use keyboard instead" drives the same readout panel from `KeyboardController`, polled every animation frame.

- [ ] **Step 1: Implement** the page per the spec above.
- [ ] **Step 2: Verify build.** Run `npm test && npm run build`. Expected: PASS.
- [ ] **Step 3: Verify in browser.** Start the dev server via the preview tool (`dev`) and open `/tracking.html`. Check: the start screen renders; with no camera permission, the error message and Retry show; "Use keyboard instead" works (arrows move the lane bar, Space logs a jump). No console errors. *The real camera can't be verified from the agent; that happens in Task 9.*
- [ ] **Step 4: Commit.** `git commit -m "feat: tracking test page"`

---

### Task 8: Publish to GitHub + Pages

> **Ask the owner first:** repo name (suggest `home-sweat-home`) and public vs private. GitHub Pages on a private repo needs a paid plan, so public is the default suggestion. Do not create or push until the owner says yes.

- [ ] **Step 1:** `gh repo create <name> --<public|private> --source . --remote origin --push`
- [ ] **Step 2:** Enable Pages from Actions: `gh api -X POST repos/{owner}/<name>/pages -f build_type=workflow` (if it already exists, use `-X PUT`).
- [ ] **Step 3:** Watch the run once: `gh run watch` on the latest deploy run. Expected: success.
- [ ] **Step 4:** Open the Pages URL `/tracking.html` in the browser pane. Expected: the start screen renders.

---

### Task 9: Owner checkpoint (the gate)

Manual. Done together with the owner on their laptop, in their real play spot.

- [ ] **Step 1:** The owner opens the page, calibrates, and tries each move. Note the latency readout (target ≤ 120 ms) and whether every move is detected reliably and without false triggers.
- [ ] **Step 1b:** Repeat the latency check with the browser forced onto the integrated GPU (Windows Settings → System → Display → Graphics → set the browser to "Power saving"), then set it back. Note both latencies.
- [ ] **Step 2:** The owner records each move at least 3 times (jump, bigJump, crouch, dive in both modes, armsUp, laneLeft, laneRight, run, and one mixed sequence). Add the files to `tests/fixtures/recordings/` and fill in `expected` counts.
- [ ] **Step 3:** Run `npm test`. Adjust `DEFAULT_CONFIG` thresholds until the fixtures pass without breaking the synthetic tests. Commit.
- [ ] **Step 4: Decisions for the owner:** (a) is the latency acceptable? (b) dive mode: prone or squat thrust? Record both in the spec's section 7, then write the game plan (spec section 6, steps 2–6).
