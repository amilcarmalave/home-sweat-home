# Home Sweat Home

A browser cardio game where your body is the controller. Your phone's camera watches you (or the laptop's), and stepping, jumping, crouching, diving and posing drive the runner. Body tracking runs on the device; only joint positions (never video) travel from the phone to the laptop, directly over your Wi-Fi.

```
npm install
npm run dev      # dev server (HTTPS, reachable on your Wi-Fi)
npm test         # unit tests
npm run deploy   # publish to GitHub Pages (gh-pages branch)
```

## The runner

Open **game.html** (from the dev server, or the Pages site), pick a runner, then either:

- **20-minute session**: warm-up, Residential Street, the Living Room (shrunk by a saucer's beam), Downtown (out through the pet door), the Kitchen, and the Home Stretch at dusk with the Bills, then a cool-down walk. Each place ends in a mini boss.
- **Quick run** (~6 min): the street and the living room.

No lives: a hit is a stumble and the chaser (the Late Fee outside, the Robo-Vac inside) closes in; stumble again while it's on you and you're caught, which costs points and your combo, and you keep running. Routes run at three heights: van and bus roofs, carports, hedges, fence grinds; book stacks, the footstool, the armrest, the cable tightrope.

- **Keyboard:** ← → / A D lanes · ↑ W Space jump · ↓ S crouch (hold to stay low) · Shift boost · hold R to "run in place" · P / Esc pause
- **Phone:** swipe ← → lanes · swipe ↑ jump · swipe ↓ crouch (keep the finger down to stay low) · tap boost
- Arms up (the camera's boost action; Shift / tap for now) declines the Cold Brew evangelist and hits Skip Intro on the Smart TV. Jump on roofs, phone zombies and the salesman's clipboard. M mutes the music.
- `` ` `` or the DEV button toggles the dev overlay (game state + incoming actions). `?session=full&stage=2` starts the full session at its third place.

Stages are hand-made sections on the music's beat grid (`src/game/content.ts`), each ending in a mini boss (`src/game/boss.ts`). The music is generated in the browser and clocked by distance (`src/game/music.ts`), so obstacles land on the beat at any running pace.

Every input is an adapter that sends the same game actions (`src/input/actions.ts`): keyboard, touch, and `ControllerActionSource`, which is where the camera tracker plugs in. `npx vite --mode http --port 5180` serves plain HTTP for desktop-only testing.

## Playing with your phone as the camera

1. On the laptop open **display.html**: the Pages site, or the dev server's `https://<laptop-ip>:5173/display.html` (Vite prints it as "Network").
2. Scan the QR code with the phone and tap **Start camera**.
   - Dev server only: the phone warns about the certificate the first time — tap *Advanced → Proceed*. (Same on the laptop.)
3. Prop the phone up: ultra-wide lens → sideways about 2 m away; main lens → upright, stand 2.5–3 m back.
4. Stand still in full view — it calibrates by itself — then move!

Phone and laptop must be on the same Wi-Fi (not a guest network) with no VPN. Press **D** on the display for settings, recording and performance details.

Design: `docs/superpowers/specs/2026-11-29-home-sweat-home-design.md`
