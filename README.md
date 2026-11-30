# Home Sweat Home

A browser cardio game where your body is the controller. Your phone's camera watches you (or the laptop's), and stepping, jumping, crouching, diving and posing drive the runner. Body tracking runs on the device; only joint positions (never video) travel from the phone to the laptop, directly over your Wi-Fi.

```
npm install
npm run dev      # dev server (HTTPS, reachable on your Wi-Fi)
npm test         # unit tests
npm run deploy   # publish to GitHub Pages (gh-pages branch)
```

## The runner

Open **game.html** (from the dev server, or the Pages site), pick a runner, then:

- **Story: The Invasion** (main): every modern annoyance turns out to be alien tech. You pop a Grabber on your morning jog and Agent Monday and Agent Friday draft you. Five chapters (Morning Jog, Shrunk!, Downtown Under Siege, Snack Heist, Home Stretch), about 20 minutes, each with a goal (pop the Grabbers, rescue the neighbours), the agents on the radio, and a boss whose mask comes off. Then it never ends: the invasion returns in waves, harder each time. Getting caught costs points, never the story; pause → End run to see your score.
- **Invasion: Endless**: streets and shrunk-down rooms rotate forever (Residential Street → beamed into the Living Room → out the pet door to Downtown → the Kitchen → …), a boss every third place, and it keeps getting harder. Getting caught ends the run; you can pay 20% of your score to keep going.
- **20-minute challenge**: a fixed workout (warm-up, five places, five bosses, victory lap) with no game over.

How it plays: things come at you down the lanes (oncoming traffic, runaway carts, drones; toy cars and oranges indoors), each announced by headlights, a horn, lane chevrons and a big ! on screen. The high road is real: traffic jams and truck convoys to run along, carport and garage rows, trampolines, fence grinds, book stairs and a toy train indoors. A hit is a stumble and the chaser (the Late Fee outside, the Robo-Vac inside) closes in; stumble again while it's on you and you're caught. Power-ups: Big Umbrella (glide), cart ride (smash low stuff), coupon magnet, agent suit (×2 and uncatchable), paper airplane (indoors). Bosses each have one move: stomp the Salesman's clipboard, climb the books to land on the Smart TV, ride the Jumbotron's truck and pull its plug, slam the Fridge's door from beside it, out-run the Bills and slide through their envelope piles.

- **Keyboard:** ← → / A D lanes · ↑ W Space jump · ↓ S crouch (hold to stay low) · Shift boost / arms up · hold R to "run in place" · P / Esc pause · M music
- **Phone:** swipe ← → lanes · swipe ↑ jump · swipe ↓ crouch (keep the finger down to stay low) · tap boost / arms up
- `` ` `` or the DEV button toggles the dev overlay. `?session=full&stage=2` starts the challenge at its third place; `?session=quick` is the old 6-minute run.

Stages are hand-made sections on the music's beat grid (`src/game/content.ts`, `session.ts`); the endless dealer (`src/game/dealer.ts`) rates each section by what's in it and deals them along a rising difficulty. Bosses live in `src/game/boss.ts`. The music is generated in the browser and clocked by distance (`src/game/music.ts`), so obstacles land on the beat at any running pace.

Every input is an adapter that sends the same game actions (`src/input/actions.ts`): keyboard, touch, and `ControllerActionSource`, which is where the camera tracker plugs in. `npx vite --mode http --port 5180` serves plain HTTP for desktop-only testing.

## Playing with your phone as the camera

1. On the laptop open **display.html**: the Pages site, or the dev server's `https://<laptop-ip>:5173/display.html` (Vite prints it as "Network").
2. Scan the QR code with the phone and tap **Start camera**.
   - Dev server only: the phone warns about the certificate the first time — tap *Advanced → Proceed*. (Same on the laptop.)
3. Prop the phone up: ultra-wide lens → sideways about 2 m away; main lens → upright, stand 2.5–3 m back.
4. Stand still in full view — it calibrates by itself — then move!

Phone and laptop must be on the same Wi-Fi (not a guest network) with no VPN. Press **D** on the display for settings, recording and performance details.

Design: `docs/superpowers/specs/2026-11-29-home-sweat-home-design.md`

## Credits

3D models and sound effects are by [Kenney](https://www.kenney.nl), released under CC0. See [public/models/CREDITS.md](public/models/CREDITS.md).
