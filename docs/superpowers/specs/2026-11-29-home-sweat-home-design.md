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
