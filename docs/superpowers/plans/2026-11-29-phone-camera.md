# Phone Camera Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the Android phone the motion sensor. The phone runs pose tracking and streams landmarks to a laptop display page that fits the screen, auto-calibrates, and shows framing hints and end-to-end latency.

**Architecture:** Two pages. `camera.html` (phone) reuses `startPoseSource` with lens choice and a 30 fps cap, and sends compact frame messages over a PeerJS WebRTC data channel. `display.html` (laptop) replaces `tracking.html`. It receives frames, converts phone timestamps to laptop time with `ClockSync`, and feeds the existing `PoseActionDetector`. The laptop camera remains a selectable source. Pure logic (framing hints, auto-calibration, protocol, clock sync, room ids, link errors) is unit-tested; browser glue is verified by hand.

**Tech Stack:** Existing TypeScript 7 / Vite 8 / Vitest 5 / MediaPipe 1.2.3, plus `peerjs` 1.5.5, `qrcode` 1.5.4 (+ `@types/qrcode`), `@vitejs/plugin-basic-ssl` 2.3.0 and `gh-pages` 6.3.0, all pinned exact.

**Spec:** `docs/superpowers/specs/2026-11-29-home-sweat-home-design.md` §10 (Revision 1). Earlier sections still apply.

## Global Constraints

- No video leaves the phone. Only landmark numbers are sent, peer-to-peer.
- PeerJS cloud broker is used for introductions only. ICE config is **STUN only, no TURN relay** (`iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]`). If the connection fails, show the error with tips and offer the laptop camera.
- Phone: lite model, 640×480, max 30 fps.
- Display page fits the viewport with no scrolling. Status text is readable at 3 m (≥ 32 px).
- Auto-calibration fires after ~2 s of a still, fully visible body.
- Prone dive counts sideways (horizontal torso + low legs) **or** forward (shoulder center below calibrated standing knee height).
- Detector timing uses laptop-clock timestamps (`clock.toLocal`).
- No GitHub Actions. Publishing is the manual `npm run deploy` to a `gh-pages` branch, and the first publish needs the owner's go-ahead.
- Plain commit messages, no AI co-author trailers.

## Review Focus

1. **Connection drops mid-session** (phone screen locks, Wi-Fi blip): the display shows "Phone disconnected — reopen the camera page" within 2 s. The detector reports `tracked: false` and does not freeze on the last pose. Test in Task 3 (`linkStatus` staleness).
2. **Malformed or foreign messages on the data channel:** they're ignored, never thrown. Test in Task 3 (`parseMessage`).
3. **Clock offset jitter** (Wi-Fi RTT spikes): the offset estimate uses the lowest-RTT samples, so one 300 ms spike moves it < 5 ms. Test in Task 3.
4. **A second phone scans the same QR code:** the display keeps the first connection and rejects the second with a clear message. Test in Task 3 (`acceptConnection`).
5. **Auto-calibration while walking into place:** it doesn't fire until the body has been still for the full window. Brief stillness that's interrupted resets progress. Test in Task 2.

---

## File Structure

```
display.html                     # replaces tracking.html (laptop/TV page)
camera.html                      # phone page
index.html                       # links to display.html
vite.config.ts                   # + basic-ssl in dev, host: true, inputs main/display/camera
package.json                     # + deploy script, new deps
src/tracking/posture.ts          # + forward prone rule
src/tracking/framing.ts          # framingHint()
src/tracking/autoCalibrate.ts    # AutoCalibrator
src/tracking/poseSource.ts       # + deviceId, maxFps, listCameras, widest zoom
src/link/protocol.ts             # message types, encode/decode, parseMessage
src/link/clockSync.ts            # ClockSync
src/link/room.ts                 # room ids, camera URL, acceptConnection, linkStatus
src/link/errors.ts               # describeLinkError
src/link/peer.ts                 # PeerJS glue (browser only)
src/display-page/main.ts         # from src/tracking-page/main.ts, reworked
src/display-page/overlay.ts      # moved from tracking-page
src/display-page/sound.ts        # beep()
src/display-page/style.css       # fit-to-screen layout
src/camera-page/main.ts
src/camera-page/style.css
tests/tracking/framing.test.ts, autoCalibrate.test.ts
tests/link/protocol.test.ts, clockSync.test.ts, room.test.ts, errors.test.ts
tests/tracking-page/hidden.test.ts → tests/pages/hidden.test.ts (covers display.html + camera.html)
```

---

### Task 1: Forward prone dive

**Files:**
- Modify: `src/tracking/posture.ts`, `tests/helpers/poseBuilder.ts` (add `proneForward()`)
- Test: `tests/tracking/posture.test.ts`

**Interfaces:**
- Produces: `proneForward(): Landmark[]` test helper. Seen from a low phone with the head toward the camera, the body is foreshortened: nose (.5,.78), shoulders y .80 (x .5±.07), hips y .76 (x .5±.05), knees y .74, ankles y .73, wrists y .84 (x .5±.12). This gives a torso angle near vertical and shoulders below calibrated kneeY (.68).
- `readPosture` behavior: in `'prone'` mode, dive = `(horizontal && lowLegs) || shoulderCenter.y > cal.kneeY`.

- [ ] **Step 1: Write failing tests:**
  ```ts
  test('forward prone (head toward camera) is dive in prone mode')  // read(proneForward()) → dive true, crouch false
  test('crouch is not forward prone')                                // read(crouching()).dive === false (shoulders .42 < kneeY .68)
  test('squat thrust is not a prone dive')                           // read(squatThrust()).dive === false in prone mode
  ```
- [ ] **Step 2:** Run `npx vitest run tests/tracking/posture.test.ts`. Expected: the first test fails.
- [ ] **Step 3:** Implement the rule in `readPosture`.
- [ ] **Step 4:** Run `npm test`. Expected: all pass, including `bending over at the waist is not a dive`.
- [ ] **Step 5:** Commit: `feat(tracking): prone dive also counts when falling forward toward the camera`

---

### Task 2: Framing hints and auto-calibration

**Files:**
- Create: `src/tracking/framing.ts`, `src/tracking/autoCalibrate.ts`
- Test: `tests/tracking/framing.test.ts`, `tests/tracking/autoCalibrate.test.ts`

**Interfaces:**
- Consumes: `PoseFrame`, `computeCalibration`, `Calibration`, `KEY_LANDMARKS`, `LM`.
- Produces:
  ```ts
  export type FramingHint = 'no-body' | 'feet-cut-off' | 'head-cut-off' | 'off-center';
  export const FRAMING_TEXT: Record<FramingHint, string>; // 'Step into the frame' | 'Feet cut off — move back or lower the phone' | 'Head cut off — move back or tilt the phone up' | 'Move to the middle'
  export function framingHint(f: PoseFrame | null): FramingHint | null;
  // null frame → 'no-body'; ankles visibility < .5 or ankle y > .97 → 'feet-cut-off';
  // nose visibility < .5 or nose y < .02 → 'head-cut-off'; hip center x < .2 or > .8 → 'off-center'; else null.

  export type AutoCalStatus = 'framing' | 'hold-still' | 'done';
  export interface AutoCalState { status: AutoCalStatus; hint: FramingHint | null; progress: number /* 0..1 */; calibration?: Calibration }
  export class AutoCalibrator {
    constructor(opts?: { stillMs?: number /* 2000 */ });
    push(f: PoseFrame | null): AutoCalState;
    reset(): void;
  }
  ```
  Behavior: while `framingHint` is non-null, status is `'framing'` and the window is cleared. Otherwise frames accumulate. When the frames in the window span ≥ `stillMs` and `computeCalibration(window)` is ok, it returns `'done'` with the calibration, and every later push returns that same done state until `reset()`. If `computeCalibration` says `'moving'`, the window is cleared (`'hold-still'`, progress 0). `progress` = span / stillMs, capped at 1.

- [ ] **Step 1: Write failing tests:**
  ```ts
  // framing
  test('null frame → no-body')
  test('ankles hidden → feet-cut-off')       // hidden(standing(), ANKLES_AND_FEET)
  test('nose hidden → head-cut-off')
  test('far left → off-center')              // shift(standing(), -0.35, 0)
  test('standing centered → null')
  // auto-calibration
  test('2 s of still standing → done with calibration')       // seq(repeat(standing(), 61), 30): last state done, calibration.hipY≈.5
  test('progress rises while holding still')                   // state after 30 frames: status 'hold-still', progress ≈ .5 (±.05)
  test('feet cut off keeps it in framing and clears progress') // 30 standing, then hidden feet → status 'framing', progress 0
  test('walking in place does not calibrate')                  // alternating shift ±0.03 for 3 s → never 'done'   [Review Focus 5]
  test('done is sticky until reset')
  ```
- [ ] **Step 2:** Run the tests. Expected: FAIL (modules missing).
- [ ] **Step 3:** Implement both modules.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(tracking): framing hints and auto-calibration`

---

### Task 3: Link logic — protocol, clock sync, rooms, errors

**Files:**
- Create: `src/link/protocol.ts`, `src/link/clockSync.ts`, `src/link/room.ts`, `src/link/errors.ts`
- Test: `tests/link/protocol.test.ts`, `clockSync.test.ts`, `room.test.ts`, `errors.test.ts`

**Interfaces:**
- Produces (`protocol.ts`):
  ```ts
  export type Message =
    | { type: 'frame'; t: number; c: number; d: number[] }   // phone-clock t/captureT; d = 33×[x,y,z,vis], 4-decimal rounded
    | { type: 'noPose'; t: number }
    | { type: 'ping'; id: number; t: number }                // display → phone, t = display clock
    | { type: 'pong'; id: number; t: number; remoteT: number } // echoes ping t, adds phone clock
    | { type: 'status'; fps: number; procMs: number; lens: string }
    | { type: 'busy' };                                       // display → extra phone
  export function encodeFrame(f: PoseFrame): Message;   // type 'frame'
  export function decodeFrame(m: Extract<Message, { type: 'frame' }>, toLocal: (t: number) => number): PoseFrame;
  export function parseMessage(raw: unknown): Message | null; // validates shape and types; frame d must have length 132 of finite numbers
  ```
- Produces (`clockSync.ts`):
  ```ts
  export class ClockSync {
    addSample(sentLocal: number, remoteT: number, recvLocal: number): void; // keeps the last 20
    get offset(): number | null;  // remote − local: median offset of the 5 lowest-RTT samples, where offset = remoteT − (sentLocal + recvLocal)/2
    get rttMs(): number | null;   // median RTT of those same samples
    toLocal(remoteT: number): number; // remoteT − (offset ?? 0)
  }
  ```
- Produces (`room.ts`):
  ```ts
  export function newRoomId(): string;                    // 8 chars from 'abcdefghjkmnpqrstuvwxyz23456789', crypto.getRandomValues
  export function displayPeerId(room: string): string;    // `hsh-${room}-display`
  export function cameraUrl(pageHref: string, room: string): string; // same directory, camera.html?room=<room>
  export function roomFromUrl(href: string): string | null;          // valid 8-char id or null
  export function acceptConnection(current: string | null, incoming: string): 'accept' | 'reject'; // reject if another peer is already connected
  export type LinkStatus = 'waiting' | 'connected' | 'stale';
  export function linkStatus(connected: boolean, lastMessageLocal: number | null, now: number): LinkStatus; // connected and no message for > 2000 ms → 'stale'
  ```
- Produces (`errors.ts`): `describeLinkError(err: unknown): { title: string; detail: string }`. Maps PeerJS `err.type`:
  - `'peer-unavailable'` → "Display not found" + "Reopen the display page and scan the new QR code."
  - `'network'` / `'server-error'` / `'socket-error'` / `'socket-closed'` → "Can't reach the pairing service" + "Check the internet connection on both devices."
  - `'webrtc'` or a message containing "ICE" → "Phone and laptop can't see each other" + "Use the same Wi-Fi (not a guest network) and turn off any VPN. Or use this device's camera instead."
  - `'browser-incompatible'` → "This browser can't connect" + "Use Chrome on the phone and Chrome or Edge on the laptop."
  - anything else → "Connection failed" + the message.

- [ ] **Step 1: Write failing tests:**
  ```ts
  // protocol
  test('encode → decode round-trips a frame with clock conversion') // decodeFrame(encodeFrame(f), t => t - 1000): t/captureT shifted by −1000, landmarks equal to 4 dp
  test('frame message is compact')                                  // JSON.stringify(encodeFrame(f)).length < 1500
  test.each([null, 42, 'x', {}, {type:'frame', t:1, c:1, d:[1,2]}, {type:'nope'}])('parseMessage rejects %j', ...) // → null   [Review Focus 2]
  test('parseMessage accepts each valid message type')
  // clock sync
  test('offset from symmetric samples')          // sent 0, remote 5100, recv 20 → offset 5090, rtt 20
  test('one RTT spike barely moves the offset')  // 10 samples rtt 20 offset 5090 + 1 sample rtt 300 skewed → |offset − 5090| < 5   [Review Focus 3]
  test('toLocal with no samples is identity')
  // room
  test('newRoomId is 8 safe chars and varies')
  test('cameraUrl / roomFromUrl round-trip')       // cameraUrl('https://x.github.io/home-sweat-home/display.html', 'abcd2345') → '.../home-sweat-home/camera.html?room=abcd2345'
  test('roomFromUrl rejects bad ids')
  test('second phone is rejected')                 // acceptConnection('peer1', 'peer2') → 'reject'; acceptConnection(null, 'peer2') → 'accept'   [Review Focus 4]
  test('link goes stale after 2 s of silence')     // linkStatus(true, 1000, 3001) → 'stale'; (true, 1000, 2900) → 'connected'; (false, null, 0) → 'waiting'   [Review Focus 1]
  // errors
  test.each(['peer-unavailable','network','webrtc','browser-incompatible'])('describeLinkError(%s) has a specific title')
  test('ICE failure mentions guest network and VPN')
  ```
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement the four modules.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(link): message protocol, clock sync, rooms, link errors`

---

### Task 4: Display page (fit-to-screen, auto-calibration, sources)

**Files:**
- Create: `display.html`, `src/display-page/main.ts`, `src/display-page/style.css`, `src/display-page/sound.ts`
- Move: `src/tracking-page/overlay.ts` → `src/display-page/overlay.ts`. Delete `tracking.html` and `src/tracking-page/*`.
- Modify: `index.html` (link to `display.html`), `vite.config.ts` (inputs `main`, `display`, `camera`), `tests/tracking-page/hidden.test.ts` → `tests/pages/hidden.test.ts` (loop over `display.html` with its CSS)
- Create: `src/link/peer.ts`

**Interfaces:**
- Consumes: everything above, plus `startPoseSource`, `PoseActionDetector`, `serializeRecording`.
- Produces (`peer.ts`, browser only):
  ```ts
  export interface Link { send(m: Message): void; close(): void }
  export function hostDisplay(room: string, h: { onMessage(m: Message, from: string): void; onConnect(from: string): void; onDisconnect(from: string): void; onError(e: unknown): void }): Link & { reject(from: string): void };
  export function joinDisplay(room: string, h: { onMessage(m: Message): void; onOpen(): void; onClose(): void; onError(e: unknown): void }): Link;
  ```
  Both create `new Peer(id?, { config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] } })`. The display uses `displayPeerId(room)` as its id. Data channels use `serialization: 'json'`. Every received payload passes through `parseMessage`; nulls are dropped.
- `sound.ts`: `beep(freq = 880, ms = 150): void` (Web Audio oscillator).

Page behavior:
- **Layout:** full-viewport stage (`100dvh`, no page scroll) with the skeleton canvas filling it. Over it: a big status line (≥ 32 px) and a small corner HUD with move chips, the lane bar, run pace, and latency. A slide-out "desk panel" (toggle button, also the `D` key) holds source choice, dive mode, recording and perf details.
- **Sources:**
  - "Phone camera" (default): create the room and show the QR code (`qrcode.toCanvas` of `cameraUrl(location.href, room)`) plus the URL as text. Status reads "Scan with your phone camera". The QR code hides once connected.
  - "This device's camera": the existing `startPoseSource` path.
- **Phone frames:** `parseMessage` → `decodeFrame(m, clock.toLocal)` → same `onFrame` as the local camera.
  - The display sends a `ping` every 1 s; each `pong` feeds `ClockSync.addSample`.
  - A second connecting peer gets `busy` and is closed.
  - Each animation frame: if `linkStatus` is `'stale'`, the status reads "Phone disconnected — reopen the camera page", and the detector gets no frames, so it reports `tracked: false` through its grace logic.
- **Calibration:** `AutoCalibrator` gets every frame until done, and the status shows `FRAMING_TEXT[hint]`, "Hold still…" with a progress ring, or "Calibrated!" plus `beep()`. Then the detector is created. "Recalibrate" (button, `C` key) resets.
- **Latency:** `now − decoded captureT` (laptop clock) as a rolling 1 s median, colored green ≤ 120 / amber ≤ 180 / red above. The desk panel shows the breakdown: phone `procMs` (from `status`) and network ≈ `rttMs / 2`.
- **Link errors:** `describeLinkError` title and detail in the status area, plus a "Use this device's camera" button.
- Recording works as before; frames are recorded after clock conversion.

- [ ] **Step 1:** Update `hidden.test.ts` to target `display.html`. Run it. Expected: FAIL (file missing).
- [ ] **Step 2:** `npm i --save-exact peerjs qrcode && npm i -D --save-exact @types/qrcode`. Implement `peer.ts`, `sound.ts`, the display page, and the moves above.
- [ ] **Step 3:** Run `npm test && npm run build`. Expected: PASS; `dist/display.html` exists.
- [ ] **Step 4: Verify in browser pane** (`npm run dev` via the preview tool, `/display.html`):
  - no page scrollbar at 1280×720 or 375×812 (mobile preset);
  - the QR code renders with a `camera.html?room=` URL;
  - switching to "This device's camera" shows the camera-blocked message with a Retry button;
  - the `D` key toggles the desk panel;
  - no console errors.
- [ ] **Step 5:** Commit: `feat: display page with phone pairing, auto-calibration and fit-to-screen layout`

---

### Task 5: Camera page (phone)

**Files:**
- Create: `camera.html`, `src/camera-page/main.ts`, `src/camera-page/style.css`
- Modify: `src/tracking/poseSource.ts`, `tests/tracking/poseSource.test.ts`, `tests/pages/hidden.test.ts` (add `camera.html`)

**Interfaces:**
- Produces (`poseSource.ts` additions):
  ```ts
  export interface PoseSourceOptions { /* existing */ deviceId?: string; facingMode?: 'user' | 'environment'; maxFps?: number }
  export async function listCameras(): Promise<{ deviceId: string; label: string }[]>; // videoinput devices (labels need prior permission)
  export function frameDue(lastT: number | null, now: number, maxFps?: number): boolean; // false if now − lastT < 1000/maxFps − 2
  ```
  `startPoseSource` uses `deviceId: { exact }` when given, else `facingMode`. It skips inference on frames where `frameDue` is false. After start, if `track.getCapabilities().zoom?.min < 1`, it applies `{ advanced: [{ zoom: min }] }`.

Camera page behavior:
- `roomFromUrl(location.href)`. If missing, show "Open this page by scanning the QR code on the display."
- Big "Start" button (camera access needs a tap). Start `startPoseSource({ facingMode: 'environment', maxFps: 30, deviceId: saved })` and `joinDisplay(room)`.
- Each `onFrame` → `link.send(encodeFrame(f))`; each `onNoPose` → `noPose`. Answer `ping` with `pong` (`remoteT: performance.now()`). Send `status` every 1 s. A `busy` message shows "Another phone is already connected."
- Lens picker: after permission, `listCameras()` fills a select that defaults to the saved choice (`localStorage` key `hsh.cameraId`, wrapped in try/catch). Changing it restarts the source.
- Wake Lock: `navigator.wakeLock?.request('screen')`, re-requested on `visibilitychange`.
- Screen content:
  - connection state ("Connecting…", "Connected — look at your laptop", or the link error from `describeLinkError`);
  - "In frame ✓" or the framing hint;
  - fps and processing ms;
  - setup tip: "Ultra-wide lens: phone sideways (landscape) about 2 m away. Main lens: phone upright, stand 2.5–3 m back."
  - A small mirrored preview with the skeleton (reuses `drawSkeleton`).

- [ ] **Step 1: Write failing tests:**
  ```ts
  test('frameDue caps rate')            // frameDue(0, 20, 30) false; frameDue(0, 32, 30) true; frameDue(null, 0, 30) true; frameDue(0, 1, undefined) true
  ```
  Then update `hidden.test.ts` to include `camera.html`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement the `poseSource` additions and the camera page.
- [ ] **Step 4:** Run `npm test && npm run build`. Expected: PASS; `dist/camera.html` exists.
- [ ] **Step 5: Verify in browser pane:** open `/display.html` and the URL its QR encodes in a second tab, at the mobile preset. The camera page renders and shows the camera-blocked message when Start is tapped. The display shows "Connecting/Connected" if PeerJS is reachable from the pane, otherwise the link error. No console errors. (A real phone is verified in Task 7.)
- [ ] **Step 6:** Commit: `feat: phone camera page streaming landmarks to the display`

---

### Task 6: HTTPS dev server and manual deploy

**Files:**
- Modify: `vite.config.ts`, `package.json`, `README.md`

- [ ] **Step 1:** `npm i -D --save-exact @vitejs/plugin-basic-ssl gh-pages`. In `vite.config.ts`, add `basicSsl()` to plugins (dev only) and `server: { host: true }`. Add the script `"deploy": "npm test && npm run build && gh-pages -d dist"`. In the README, add how to use the phone on the dev server (the `https://<laptop-ip>:5173/display.html` the dev server prints, and accepting the certificate warning on the phone once) and how to `npm run deploy`.
- [ ] **Step 2:** `npm run dev` (background). Expected: the output lists an `https://` Network URL. Stop it.
- [ ] **Step 3: Ask the owner before publishing.** On a yes:
  - `npm run deploy`;
  - switch Pages to the branch: `gh api -X PUT repos/amilcarmalave/home-sweat-home/pages -f build_type=legacy -f "source[branch]=gh-pages" -f "source[path]=/"`;
  - after about a minute, check that `https://amilcarmalave.github.io/home-sweat-home/display.html` and `.../camera.html` return 200.
- [ ] **Step 4:** Commit: `chore: https dev server and manual gh-pages deploy`

---

### Task 7: Owner checkpoint (the gate)

Manual, with the owner, the Android phone and the laptop at home.

- [ ] **Step 1:** Open `display.html` on the laptop (Pages URL, or the dev server's https Network URL) and scan the QR code with the phone. Confirm the connection.
- [ ] **Step 2:** Lens: does the picker show an ultra-wide option? Record the phone model and which lens works, then set up the phone per the tip.
- [ ] **Step 3:** Auto-calibration triggers; every move registers; note the latency (target ≤ 120 ms) and its breakdown.
- [ ] **Step 4:** Dive: forward and sideways prone versus squat thrust. The owner picks one.
- [ ] **Step 5:** Record each move at least 3 times and add the recordings to `tests/fixtures/recordings/` with `expected` counts. Tune `DEFAULT_CONFIG` until the fixtures pass. Commit.
- [ ] **Step 6:** Record the decisions in spec §10.8. Next, write the plan for the phone motion controller (§10.11) or the game, whichever the owner prefers.
