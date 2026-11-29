# Home Sweat Home — Design

*Working title. Date: 2026-11-29.*

## 1. What this is, and why

A browser game for cardio at home. The player's body is the controller: a laptop
webcam watches them, and stepping, jumping, crouching, diving and posing drive a
tiny runner through a giant house. The game only moves forward — and only scores
— when the player physically moves.

**Why:** the owner wants an exercise habit that doesn't feel like exercise.
Success is *sweating and playing for 20 minutes without noticing the time*.
It should be fun alone and better with people in the same room.

**Tone:** "modern life is ridiculous and we're all in it together." Every room of
the house is a shared everyday annoyance (ads, bills, rogue smart devices, the
crypto friend, the door salesman), played for laughs. Satire of situations and
archetypes, never of real, named people or real conflicts.

**What makes it different from typical endless runners:** the world rewards
*engaging*, not just dodging — stomp enemies, smash crates, take forks and
shortcuts, find hidden paths, use different platform heights, ride things.
It is built from designed rooms, challenges and timed sessions, not one endless
identical track.

## 2. Goals, non-goals, anti-goals

**Goals (long term)**
- Body-controlled play using a laptop's built-in webcam, no install.
- Rooms themed on modern-life annoyances, each ending in a mini boss; a final boss.
- Timed sessions (e.g. 5, 10, 20 min) assembled from rooms/challenges.
- Local multiplayer in the same room: split screen, each player on their own
  course, with co-op sections.
- Optional phone-in-pocket controller (faster jump detection, running pace,
  more players without more floor space).
- Free friends scoreboard (friend codes) later.
- Online multiplayer later (each player on their own machine, others shown as
  live "ghost" runners; no split screen).
- Content is data-driven so a new obstacle, event or room is quick to add.

**Non-goals (for now)**
- App store release (allowed later, not designed for now).
- Paid servers or any server-side computation.
- Accounts/login to play.
- Online play, phone controller, scoreboards in the first version.
- Realistic graphics.

**Anti-goals (failure even if it "works")**
- Controls that feel laggy or unfair — a missed detection that costs the player
  is worse than a slightly easier game.
- Punishing the harder move: the high-effort option (e.g. stomach dive) must
  never be the riskier choice because of bad level timing.
- Feeling like a workout app / chore (menus of stats, nagging).
- Making fun of real, identifiable people, real wars or tragedies; using
  copyrighted meme images.
- A recreation of an existing game (Subway Surfers, Running with Friends, etc.)
  — name, characters, art, levels or look. Genre mechanics only.
- Sending camera video anywhere. Video never leaves the player's machine.

## 3. Constraints

- Runs in a desktop browser (Chrome/Edge first) on a Windows laptop with a
  built-in webcam. Output can go to a TV/monitor via cable; casting is not
  targeted (lag).
- All computation on the player's device. Static hosting on GitHub Pages.
- Play space: roughly 2–3 m from the laptop, room to step one stride left/right.
- Code on GitHub from day one.
- Original theme, characters and art. Free CC0 asset packs (e.g. Kenney,
  Quaternius) for placeholder/low-poly props.

## 4. Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Browser game: Three.js for 3D + MediaPipe Pose (in-browser, GPU) + WebRTC for phones later | No install, share by link, camera & phone inputs well supported in browsers, online play later uses the same peer tech. Weaker level-editing tools → levels built from data files of reusable chunks. Graphics a step below native, fine for cartoony low-poly. |
| B | Godot/Unity desktop app | Better tools, physics, graphics, store path. Requires install; camera tracking needs a plugin or separate Python process (extra lag, setup pain); phone networking from scratch. |
| C | Engine exported to web + browser-side tracking bridge | Best tools and a link, but fragile glue between engine and browser tracking. Too risky for v1. |

**Why A:** matches the owner's priorities — GitHub-first, laptop camera, local
multiplayer with phones, online later, quick content drops.

## 5. How it works

### 5.1 Overview

```
 webcam ─► Pose tracker (MediaPipe, in browser) ─┐
 keyboard (dev/testing) ─────────────────────────┼─► Controller layer ─► Game actions ─► Game (Three.js)
 phone sensors (later, via WebRTC) ──────────────┘    (one per player)
```

Everything except the game itself talks in **game actions**, so a player can be
driven by a camera region, a keyboard, a phone, or (later) a remote peer.

### 5.2 Game actions (the controller contract)

Each player's controller produces, every frame:
- `laneX` — continuous horizontal position (−1 … +1); the game snaps to 3 lanes
  with hysteresis. Camera gives absolute position, so the game self-corrects.
- `jump` (event), with optional `bigJump` (jump with arms up) for top-tier platforms.
- `crouch` (held state) — low-effort duck/slide.
- `dive` (event + held state) — body flat, stomach down: high-effort, high-reward
  break/slide.
- `armsUp` (held state) — poses: captcha gates, power-up activation, "go viral".
- `runPace` (0…1) — running in place intensity (knee lift / bounce frequency);
  drives riding speed and "endless scroll" sections.
- `tracked` (bool) + `confidence` — player visible or not (pause/prompt if lost).

### 5.3 Camera tracking

- MediaPipe Tasks Vision **PoseLandmarker** (lite model first), GPU delegate,
  fed from `requestVideoFrameCallback`. Mirrored view.
- **Calibration** at start (~5 s, standing still, full body in frame): record
  standing hip height, torso length, shoulder width, center x. All thresholds
  are relative to the player's own body size, so distance/height don't matter.
- **Detection (initial rules; thresholds tuned during the tracking test):**
  - Lane: hip-center x vs calibrated center, with hysteresis bands.
  - Jump: hip rises above baseline by a fraction of torso length with upward
    velocity — trigger on *takeoff*, not apex.
  - Crouch: hip drops below baseline by a fraction of torso length.
  - Dive: shoulder→hip vector near horizontal and hips near floor level.
    If the body drops below the frame bottom quickly from a crouch, treat as dive.
  - Arms up: both wrists above the head.
  - Run pace: frequency of alternating knee lifts / vertical hip bounce.
- **Latency target:** motion → on-screen reaction ≤ 120 ms on the owner's laptop.
  A debug overlay shows capture-to-action time and model FPS.
- Privacy: frames are processed in memory and discarded; nothing recorded or sent.

### 5.4 The game

- **View:** third-person, camera behind a tiny runner, three lanes, mirror
  mapping (step left → runner goes left).
- **Track** built from **chunks** defined in data (JSON): each chunk lists
  obstacles, pickups, platforms (with heights), forks and hidden paths.
  A **room** = an ordered/weighted set of chunks + a mini boss. A **session** =
  a sequence of rooms sized to a target duration.
- **Design rules for chunks:**
  - Every obstacle has an **easy way and a harder, better-paying way**
    (e.g. crouch under vs dive through and smash).
  - After any dive opportunity, ≥ 2 s of clear track (getting up takes time).
  - Vary the move types within each minute (don't chain 20 jumps).
  - Mini bosses are short high-intensity bursts (≈ 30–60 s) → natural intervals.
- **Interactions:** stomp (jump onto), smash (crouch-slide / dive into crates),
  forks (step toward branch), hidden paths (dive under / hold squat through),
  platforms at multiple heights, rideables (speed set by `runPace`).
- **Forward motion (owner decision): auto-run + boost.** The runner moves at a
  steady base speed set by the room (predictable spacing, fixed room length).
  Running in place (`runPace`) adds a speed boost and a score multiplier on top,
  capped so obstacle timing stays fair. Chunk timing is designed at base speed
  and validated at max boost.
- **Scoring:** coins, stomps, smashes, hidden-path finds, combos; effort bonus
  for choosing the harder option. Getting hit costs points/time, not instant
  game over in timed sessions.

### 5.5 Rooms (content plan)

| Room | Annoyance | Example content | Mini boss |
|---|---|---|---|
| Front Door | Visitors | Door salesman popping out, package pile-ups, sticky "sorry we missed you" notes | The Salesman's Big Pitch |
| Living Room | Ads everywhere | Pop-up ads (fake X), "Are you still watching?" jumping jacks, cookie-banner wall | The Smart TV |
| Kitchen | Inflation | Rising price-tag platforms, shrinkflation cereal, self-checkout "unexpected item" freeze | The Firmware-Updating Fridge |
| Home Office | AI takeover | Chatbot wrong directions (fork), captcha pose gates, smart speaker lights-out | The Rogue Robot Vacuum (chase) |
| Bedroom | Doomscroll | Notification swarm (swat), endless-scroll treadmill (run pace), group-chat avalanche | TBD |
| Garage | Crypto Dave | Dave's "opportunities", DaveCoins that crash, hype hamster wheel ride | Dave's Rug Pull |
| Final | The Bills | Mailbox monster firing bills; co-op vs the Late Fee | The Bills |

Topical/seasonal events (tax season, big tournament, holidays) are added as data.

### 5.6 Local multiplayer (later phase)

- 2 players share the camera: frame split down the middle, left half = P1,
  right half = P2 (calibrated separately). Screen split side by side.
- Each player runs their own course (same seed). **Co-op sections:** tracks merge
  visually for a stretch where both must act (both dive to break a giant wall,
  both hold a squat to keep a gate open). In solo play the partner's share is
  auto-filled.
- Extra players join with phones.

### 5.7 Safety & comfort

- First-run notice: clear the space, non-slip surface; a mat is recommended for dives.
- **Low-impact mode:** replaces dive with crouch and jump with a quick knee lift.
- Pause automatically when the player leaves the frame.

## 6. First playable version (v1)

Scope is deliberately small to prove the core loop is fun and the controls feel fair.

1. **Tracking test page** (built first): webcam + pose skeleton overlay,
   calibration, live detection of each action, latency/FPS readout. Gate: if
   camera latency or dive detection is unacceptable here, revisit before building
   the game. **Dive at the gate:** test full stomach-down dive with the laptop in
   the owner's real play spot. If lying flat can't be tracked reliably, the
   proposed fallback is a squat thrust (drop to a squat with hands on the floor,
   then back up) as the dive — the owner confirms the choice at this gate.
2. **One room — Home Office "AI Takeover"** (~3–5 min): drones to stomp, paper
   stacks to smash, a chatbot fork, a captcha pose gate, a hidden path, platforms
   at two heights, ending in the **Rogue Robot Vacuum** chase mini boss.
3. **Solo camera play**, plus keyboard controls for development and testing.
4. Score shown at the end, best score saved locally in the browser.
5. Placeholder low-poly art from CC0 packs; simple sounds.
6. Deployed to GitHub Pages from the GitHub repo.

**Later phases (rough order):** more rooms + timed sessions → 2-player split
screen + co-op sections → phone controller → friends scoreboard (Supabase free
tier, friend codes) → online ghost multiplayer → weekly/seasonal events.

## 7. Decided by the owner

- Camera-first controls, phone as optional add-on later.
- Browser approach (A).
- Tiny runner in a giant house, rooms themed on modern-life annoyances, with
  mini bosses per room and a final boss.
- Not endless: challenges and timed sessions.
- Engage-don't-just-dodge interactions; stomach-down dive as the high-reward slide.
- Local multiplayer: split screen, own courses, co-op sections. Online later,
  without split screen.
- Free scoreboards later; no paid servers.
- Runner auto-runs at a base speed; running in place gives a capped boost and
  score multiplier.

## 8. Calls made by Claude (owner can override)

- Working title "Home Sweat Home".
- First room is Home Office / Robot Vacuum (showcases forks, poses, chase).
- Tech: TypeScript + Vite, Three.js, `@mediapipe/tasks-vision`, GitHub Actions
  deploy to Pages.
- Tracking test page before the game.
- Hits cost points/time rather than ending the run.
- Low-impact mode and safety notice.

- Low-impact mode is a later phase, not v1 (keeps v1 level validation to one mode).
- Captcha pose gates in v1 use only `armsUp`; more poses (T-pose, one arm, etc.)
  are a later addition to the controller contract.
- Owner's dev laptop: AMD Ryzen AI 9 HX 370, RTX 4060 Laptop GPU, 32 GB RAM —
  ample headroom for Three.js + MediaPipe together. Still test on the integrated
  GPU (Radeon 890M) path since browsers may pick it.
- Tuning workflow: the tracking test page can **record landmark sequences** to a
  file; the owner records each move a few times at checkpoints in the plan, and
  those recordings become unit-test fixtures for detection logic.

## 9. Left to the builder

Exact detection thresholds (tuned on the test page), code structure, art and
audio choices, chunk file format details, test approach (detection logic should
be unit-testable against recorded landmark sequences), performance tuning.

---

## 10. Revision 1 — Phone as the camera (2026-11-29)

*Supersedes the "laptop built-in webcam" parts of §3, §5.1, §5.3 and §6 step 1.
Everything else stands.*

### 10.1 Why

First real test on the owner's laptop: tracking worked, but the built-in camera's
field of view could not fit the whole body at 2–3 m from a desk, so calibration
failed or tracking dropped whenever the feet left the frame. The test page was
also unusable from across the room (it needed scrolling and a click before
running back into position). The owner has an Android phone with a wide-angle
camera and chose to make **the phone the motion sensor** ("phone as Kinect").

### 10.2 Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | Phone as a Windows webcam via an app (Phone Link / DroidCam) | No code, but adds ~100 ms+ delay, may not use the ultra-wide lens, extra app to run. Fine as a quick experiment, not the product. |
| **B (chosen)** | **Phone runs pose tracking in its browser and sends only landmarks to the laptop over Wi-Fi (peer-to-peer)** | Wide lens, lowest delay (no video over the network; ~10–30 ms on local Wi-Fi), laptop free to render the game, matches the later "phones join" multiplayer idea. Needs a pairing step and HTTPS. |
| C | Phone streams video, laptop runs tracking | Video encode + network adds the most delay. Rejected. |

### 10.3 How it works

```
 Phone (camera page)                          Laptop (display page)
 camera ─► MediaPipe Pose ─► PoseFrame ──WebRTC data channel──► PoseActionDetector ─► game / readouts
                                (landmarks only, ~1 KB/frame)
```

- **Two pages:**
  - `display` (laptop/TV): big player view, pairing QR code, calibration,
    move readouts, latency. Runs the existing calibration + detector code
    unchanged — the detector just receives PoseFrames from the network instead
    of the local camera.
  - `camera` (phone): opens the back camera, runs MediaPipe (same
    `poseSource` code), streams PoseFrames. Shows a minimal "connected /
    you're in frame" screen and keeps the screen awake (Wake Lock API).
- **Pairing:** the display page shows a QR code containing the camera-page URL
  plus a one-time room id. The phone scans it with its normal camera app, the
  page opens, and the two connect peer-to-peer. A free public signaling broker
  (PeerJS cloud) is used **only to introduce the two devices**; pose data then
  flows directly between them over the local network. No video ever leaves the
  phone.
- **Wide lens:** the camera page lists the phone's back cameras and lets the
  owner pick one (Android Chrome exposes several on many phones); it remembers
  the choice. If the browser offers a `zoom` setting below 1, it uses the
  widest. Which lens is reachable on the owner's phone is checked at the gate.
- **Clocks:** phone and laptop clocks differ, so latency is shown as
  *phone processing (capture → landmarks, measured on the phone)* +
  *network one-way (half of a measured ping round trip)*. Detector timing
  (velocities, grace periods) uses phone timestamps, which are consistent
  with each other.
- **Laptop camera stays available** as a "this device" option on the display
  page (useful for quick tests); the phone is the recommended setup.
- **HTTPS:** phones only allow camera access on secure pages.
  - Published: the GitHub Pages site (HTTPS) is kept. It is updated with a
    manual deploy command that pushes the built site to a `gh-pages` branch —
    no GitHub Actions (owner decision).
  - Development: the dev server runs with a local self-signed certificate on
    the home network so the phone can open it (one-time "proceed anyway"
    warning on the phone).

### 10.4 Playable from across the room

- Display page fits the window with no scrolling: the skeleton/stage fills the
  screen, readouts overlay it in large type readable at 3 m.
- **Auto-calibration:** once the whole body (head to feet) is visible and still
  for ~2 s, calibration runs by itself, with a big on-screen countdown and a
  sound cue when done. A "Recalibrate" control remains.
- **Framing hints** in large text when not calibrated: "Feet cut off — move
  back or lower the phone", "Step into the frame", "Hold still".
- Recording controls stay on the display page (they're used at the desk).

### 10.5 Phone setup guidance (shown on the camera page)

Phone upright (portrait) on the floor or a low shelf, about 2 m in front of
you, propped against something, ultra-wide lens selected. The laptop/TV can
be anywhere you can see it.

### 10.6 Revised first steps

1. Display page rework (fit-to-screen, auto-calibration, framing hints) —
   works with the laptop camera immediately.
2. Phone camera page + pairing + landmark streaming + latency readout.
3. HTTPS dev server + manual Pages deploy.
4. Owner gate (as §6 step 1 / Task 9): latency, lens choice, every move,
   dive mode, recordings.

Then the game (§6 steps 2–6) as before.

### 10.7 Deferred

- Tracking with feet out of frame (knee/hip-only fallback): worth doing, but
  the wide lens should fix framing first; revisit at the gate if feet still
  get cut off.
- Two players on one phone camera, and phone-in-pocket sensors: later phases
  as in §5.6.

### 10.8 Decided by the owner (this revision)

- Use the Android phone's camera via approach B.
- No GitHub Actions for now.

### 10.9 Calls made by Claude (this revision)

- PeerJS cloud broker for pairing (free, introduces devices only).
- Detector runs on the laptop; the phone only produces landmarks.
- Keep GitHub Pages with manual `gh-pages` branch deploys; self-signed HTTPS for dev.
- Auto-calibration after ~2 s of a still, fully visible body.

### 10.10 Builder-check resolutions (Claude's calls, owner can override)

- **Phone orientation follows the lens.** Ultra-wide reachable → phone in
  **landscape** about 2 m away (an ultra-wide fits full height *and* lane width
  plus lying down at that distance). Only the main lens → **portrait**, stand
  2.5–3 m back. The camera page works in either orientation and the setup text
  adapts to the lens picked.
- **Prone dive in both directions.** A player facing the screen naturally drops
  *forward* (head toward the phone), which foreshortens the torso, so the
  current "torso horizontal in the image" rule would miss it. Prone dive will
  count when **either** the torso is horizontal with low legs (sideways) **or**
  the shoulders drop below the calibrated standing knee height (forward). The
  gate still decides prone vs squat thrust.
- **No ultra-wide in Chrome?** Fallback is portrait on the main lens (above);
  the webcam-app route (option A) is not built.
- **Phone performance:** lite pose model, 640×480, capped at 30 fps on the phone
  to keep phone processing well inside the latency budget; the camera page
  shows its own fps and processing time.
- **If the direct connection fails** (guest Wi-Fi isolation, VPN, laptop on a
  different subnet): **no internet relay** — data stays on the local network.
  The display page shows a clear error with network tips ("same Wi-Fi, not a
  guest network, VPN off") and offers the laptop camera instead.
- **Clock sync:** the display estimates the phone↔laptop clock offset from
  ping/pong round trips (smoothed) and converts incoming frame timestamps to
  laptop time before feeding the detector, so `poll(now)` grace/hold timing stays
  correct.

### 10.11 Next phase (owner request): phone motion controller, held in hand

A second controller option using the phone's accelerometer + gyroscope while the
player **holds the phone in their hand** (no stand needed). It implements the same
controller contract (§5.2) and reuses this revision's pairing/streaming link.
Planned after the phone-camera gate; gets its own short design before building.

Proposed (to be refined in that design):
- Calibration: stand still holding the phone naturally (learn gravity
  direction / hand orientation), then a guided step left and step right.
- **Lanes are step events, not positions:** a side step = one lane; two quick
  steps or one big hop = two lanes (distinguished by estimated sideways hand
  travel during the step, tuned with recordings). The 3-lane edges re-sync
  missed steps (two steps left always reaches the left lane). Optional
  "hop-and-return" style keeps the player physically centered.
- Jump = free-fall signature; run pace = bounce rhythm; arms up = phone raised
  overhead; crouch = fast drop then held low. Prone dive likely becomes squat
  thrust in this mode.
