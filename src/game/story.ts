/**
 * Story mode: "The Invasion". Every modern annoyance is alien tech softening
 * us up. On your morning jog you pop a Grabber by accident, and two agents in
 * black suits, Agent Monday and Agent Friday, draft you on the spot. Five
 * chapters, each a place with a goal, a radio script and a boss whose mask
 * comes off. Getting caught costs points, never the run.
 */
import { LIVING, RESIDENTIAL, STAGES, mirrored, rest, type Chapter, type RadioLine, type Section, type StageDef } from './content';
import { ALIENS_IN, ALIENS_OUT, EXPERT_IN, EXPERT_OUT } from './patterns';
import { COOL_DOWN, DOWNTOWN, KITCHEN } from './session';

/**
 * Chapter 1's set pieces: each one asks for a different move than dodging.
 * (Beats are 6 m here. Nothing moves at you around a freeze or a push.)
 */
const MOMENTS_OUT: Section[] = [
  {
    // A scanner drone sweeps the street: stop dead, hold still, be a lawn ornament.
    id: 'act-natural',
    title: 'Act natural',
    beats: 20,
    build: (s) => {
      s.coins(0, 1, 4);
      s.moment(5, { kind: 'freeze' });
      s.coins(0, 8, 6);
      s.ob('note', -1, 13);
      s.ob('bins', 1, 15);
      s.arcOver(1, 15);
    },
  },
  {
    // It comes back, looks longer, and there's a second pass.
    id: 'act-natural-2',
    title: 'Scanner sweep',
    beats: 24,
    build: (s) => {
      s.moment(3, { kind: 'freeze', amount: 2.0 });
      s.coins(0, 5, 3);
      s.moment(9, { kind: 'freeze', amount: 3.2 });
      s.coins(0, 11, 6);
      s.ob('boxes', 0, 17);
      s.arcOver(0, 17);
    },
  },
  {
    // A breather: the Agency van rolls alongside, Monday makes an offer, you answer with your feet.
    id: 'the-offer',
    title: 'The offer',
    beats: 26,
    pace: 0.72,
    breather: true,
    build: (s) => {
      s.coins(0, 2, 6, { step: 1 });
      s.moment(17, { kind: 'choice', id: 'offer', left: 'I HAVE A|MEETING AT 9', right: "FINE.|I'M IN." });
      s.coins(-1, 18, 4);
      s.coins(1, 18, 4);
    },
  },
  {
    // The camera swings round: a short cut through the back yards, side-on, jump and duck.
    id: 'back-yards',
    title: 'Short cut: back yards',
    beats: 32,
    build: (s) => {
      s.moment(0, { kind: 'side', amount: 32 });
      s.ob('bins', 0, 4);
      s.arcOver(0, 4);
      s.ob('dog', 0, 7);
      s.arcOver(0, 7);
      s.ob('sprinkler', 0, 10);
      s.chain(0, 13, ['hedgeTop']);
      s.ob('trampoline', 0, 17);
      s.coins(0, 17.6, 6, { arc: 4.5, step: 0.4, y: 0.5 });
      s.ob('boxes', 0, 22);
      s.ob('sprinkler', 0, 24.5);
      s.chain(0, 27, ['fence']);
    },
  },
  {
    // Mr Henderson's car, battery drained by Grabbers, across the road: run in place to push it.
    id: 'jump-start',
    title: 'Jump start',
    beats: 22,
    build: (s) => {
      s.moment(3, { kind: 'push', amount: 14 });
      s.coins(0, 9, 8, { step: 0.5 });
      s.ob('note', -1, 16);
      s.ob('note', 1, 17);
    },
  },
  {
    // Side-on again, up on the carports: jump the gaps between the roofs.
    id: 'roof-hop',
    title: 'Carport hop',
    beats: 30,
    build: (s) => {
      s.moment(0, { kind: 'side', amount: 30 });
      s.chain(0, 3, ['ramp', 'carport', 7, 'carport', 8, 'carport', 7, 'carport']);
      s.special(0, 20, 3.4);
      s.ob('bins', 0, 26.5);
    },
  },
];

/** Chapter 2's set pieces, at 1/30 scale in the living room (beats are 6.25 m). */
const MOMENTS_IN: Section[] = [
  {
    // The house cat looks up over its cushion. At this size you are a very interesting bug.
    id: 'cat-nap',
    title: 'The cat',
    beats: 22,
    build: (s) => {
      s.coins(0, 1, 4);
      s.moment(5, { kind: 'freeze', who: 'cat', amount: 2.6 });
      s.coins(0, 8, 6);
      s.ob('book', -1, 13);
      s.ob('cable', 1, 15);
      s.arcOver(1, 15);
    },
  },
  {
    // It's awake now. Two looks, the second one long.
    id: 'cat-nap-2',
    title: 'The cat (again)',
    beats: 24,
    build: (s) => {
      s.moment(3, { kind: 'freeze', who: 'cat', amount: 1.8 });
      s.coins(0, 5, 3);
      s.moment(9, { kind: 'freeze', who: 'cat', amount: 3.4 });
      s.coins(0, 11, 6);
      s.ob('toycar', 0, 17);
      s.arcOver(0, 17);
    },
  },
  {
    // A breather on the rug. The Smart TV asks the question. Answer with your feet.
    id: 'still-watching',
    title: 'Are you still watching?',
    beats: 26,
    pace: 0.72,
    breather: true,
    build: (s) => {
      s.coins(0, 2, 6, { step: 1 });
      s.moment(17, { kind: 'choice', id: 'watching', left: 'YES', right: 'NO' });
      s.coins(-1, 18, 4);
      s.coins(1, 18, 4);
    },
  },
  {
    // Side-on along the sofa: pillow ramp, footstools, the long armrest.
    id: 'cushion-hop',
    title: 'Cushion hop',
    beats: 30,
    build: (s) => {
      s.moment(0, { kind: 'side', amount: 30 });
      s.chain(0, 3, ['pillow', 'footstool', 6, 'footstool', 7, 'armrest']);
      s.special(0, 16, 3.4);
      s.ob('book', 0, 25);
    },
  },
  {
    // Side-on through the charger cables and pop-ups: jump, duck, jump, duck.
    id: 'charger-dash',
    title: 'Charger dash',
    beats: 26,
    build: (s) => {
      s.moment(0, { kind: 'side', amount: 26 });
      s.ob('cable', 0, 3);
      s.ob('popup', 0, 5.5);
      s.ob('toycar', 0, 8);
      s.ob('popup', 0, 10.5);
      s.chain(0, 13, ['book']);
      s.ob('cable', 0, 16);
      s.ob('popup', 0, 18);
      s.ob('cable', 0, 20);
      s.coins(0, 21, 4);
    },
  },
  {
    // A flopped teddy across the rug and book stacks either side: shove it.
    id: 'teddy-jam',
    title: 'Teddy jam',
    beats: 22,
    build: (s) => {
      s.moment(3, { kind: 'push', who: 'teddy', amount: 12 });
      s.coins(0, 9, 8, { step: 0.5 });
      s.ob('cable', -1, 16);
      s.ob('cable', 1, 17);
    },
  },
];

const LISTS = [MOMENTS_OUT, MOMENTS_IN, RESIDENTIAL, LIVING, DOWNTOWN, KITCHEN, ALIENS_OUT, ALIENS_IN, EXPERT_OUT, EXPERT_IN];
const sec = (id: string): Section => {
  const m = id.endsWith('~m');
  const base = m ? id.slice(0, -2) : id;
  for (const l of LISTS) {
    const s = l.find((x) => x.id === base);
    if (s) return m ? mirrored(s) : s;
  }
  throw new Error(`story: no section ${id}`);
};
const secs = (...ids: (string | number)[]) => ids.map((x) => (typeof x === 'number' ? rest(x, 0) : sec(x)));

const M = (text: string): RadioLine => ({ who: 'monday', text });
const F = (text: string): RadioLine => ({ who: 'friday', text });
const Y = (text: string): RadioLine => ({ who: 'you', text });
const A = (text: string): RadioLine => ({ who: 'alien', text });

const base = (id: string) => STAGES.find((s) => s.id === id)!;

// ---------------------------------------------------------------- the chapters

const CH1: Chapter = {
  n: 1,
  title: 'Morning Jog',
  goal: { kind: 'pop', target: 5, label: 'Grabbers popped' },
  van: true,
  reveal: true,
  intro: [Y('Just a quick jog before work. Nice and normal.'), A('Hello, fellow human. Would you like a free Wi-Fi?')],
  onSection: {
    'first-contact': [M('Hold it, citizen! Those are not delivery drivers.'), F('Jump on them. They pop. It’s very satisfying.')],
    'two-way': [M('Name’s Monday. That’s Friday. You just popped a Grabber, so you’re drafted.'), Y('I have a meeting at nine.')],
    'grabber-wave': [F('Wave incoming. Feet first, rookie.')],
    'agency-drop': [M('Supply drop! Agency mallet. Arms up to swing it.'), F('Try not to bonk the mailman. Again.')],
    'traffic-jam': [F('Take the high road. Grabbers can’t climb.'), M('That’s a rumour. Climb anyway.')],
    salesman: [Y('Is that the guy who sold my neighbour gutters?'), M('Keep an eye on him.')],
    runaway: [F('Runaway cart. Jump it. Grabbers love supermarkets.')],
    zombies: [Y('Are those people or Grabbers?'), M('Phone zombies. Human. Mostly.')],
    'cold-brew': [F('The Church of Cold Brew is a front. Arms up, decline politely.')],
    'backyard-bounce': [M('Trampoline. Agency-issued. Probably.')],
    'act-natural': [Y('What’s that humming?')],
    'act-natural-2': [F('Scanner’s back. And it’s suspicious now.')],
    'the-offer': [M('Ease off, rookie. Catch your breath. We need to talk.'), M('The Agency wants you. Left or right, your call.')],
    'roof-hop': [M('Carport roofs. Mind the gaps.')],
  },
  moments: {
    freeze: [F('Scanner! FREEZE. You’re a lawn ornament now.')],
    cleared: [M('Nobody here but us flamingos.')],
    spotted: [A('HUMAN DETECTED. Also: nice shoes.'), F('Ornament’s blown. Run!')],
    push: [Y('That’s Mr Henderson’s car.'), M('Grabbers drained the battery. Push it: run in place!')],
    pushHelp: [M('Fine. I’ll help. Don’t tell Friday.')],
    pushed: [F('It starts! Henderson honks thanks. Twice. Bit much.')],
    side: [F('Short cut through the yards. Hop the fences, mind the dog.')],
  },
  choices: {
    offer: [
      [M('Your meeting is cancelled.'), Y('Since when?'), M('Since the Grabbers ate your calendar. You’re in.')],
      [M('Silence. I’ll take that as a yes.')],
      [F('Knew it. Welcome aboard, rookie.'), M('Paperwork later. Run now.')],
    ],
  },
  bossIntro: [M('That salesman again. His pitch is 90 % static.'), F('Get behind his cart. Stomp the clipboard.')],
  bossWin: [Y('He… he peeled.'), M('IT WAS ALIENS ALL ALONG. It’s always aliens.'), F('The ads, the bills, the gutters: all theirs.')],
  outro: [F('Agency shrink ray, rookie. Aim for your pet door.'), M('Don’t fight the shrink. Keep running.')],
};

const CH2: Chapter = {
  n: 2,
  title: 'Shrunk!',
  goal: { kind: 'pop', target: 6, label: 'Scouts popped' },
  intro: [Y('Why is the rug the size of a highway?'), F('You’re a thirtieth of you. The scouts are your size now.'), M('Fair fight. Finally.')],
  onSection: {
    'scout-raid': [F('Scouts on toy cars. Hop on, pop off.')],
    'sock-heist': [M('So THAT’s where the socks go.'), F('Umbrella’s on the floor. Bounce their beams.')],
    'tiny-stack': [A('We are one tall scout.'), Y('You are three short liars.')],
    popups: [M('Every pop-up hides a scout. Don’t click anything.')],
    'toy-train': [F('All aboard. The train goes your way.')],
    remote: [M('The remote. Every house has one, nobody knows where it is.')],
    'mug-alley': [Y('Who leaves this many mugs on the floor?'), F('You do.')],
    armrest: [F('Up the pillow, along the armrest. Mind the drop.')],
    'ad-storm': [M('Ad storm! Duck everything with a fake X.')],
    'cat-nap': [Y('Is that… Mittens?'), F('At this size Mittens is a predator. Don’t be interesting.')],
    'cat-nap-2': [M('Mittens is up. She’s seen something.')],
    'still-watching': [F('Ease off. The TV’s trying to talk to you.'), A('ARE YOU STILL WATCHING?')],
    'cushion-hop': [M('Along the sofa. The footstools are load-bearing.')],
    'charger-dash': [F('Cables low, pop-ups high. Jump, duck, jump, duck.')],
  },
  moments: {
    freeze: [F('Cat! FREEZE. You’re a crumb. Crumbs don’t move.')],
    cleared: [M('She’s lost interest. Typical cat.')],
    spotted: [A('…mrrrp?'), Y('It’s looking at me!'), F('RUN, crumb!')],
    push: [Y('Teddy’s flopped across the rug.'), M('Shove him. Run in place!')],
    pushHelp: [M('He’s heavier than he looks. I’ll lean on him.')],
    pushed: [F('Teddy rolls. He seems fine with it.')],
    side: [F('Side-on. Jump the low stuff, duck the high stuff.')],
  },
  choices: {
    watching: [
      [A('GREAT! AUTOPLAYING 14 MORE EPISODES.'), F('Wrong answer, rookie.')],
      [A('I’LL ASSUME YES.'), M('Silence never works with these things.')],
      [A('…'), M('It’s sulking. Good. Sulking TVs make mistakes.')],
    ],
  },
  bossIntro: [M('The Smart TV is their relay. Kill the signal.'), F('Climb the books. Land on the power button.')],
  bossWin: [A('…are you still watching?'), Y('No.'), M('Relay down. Their signal’s scrambled for a block.')],
  outro: [F('Pet door, rookie. You’ll grow back on the way out.'), Y('Will it hurt?'), M('Only your pride.')],
};

const CH3: Chapter = {
  n: 3,
  title: 'Downtown Under Siege',
  goal: { kind: 'rescue', target: 4, label: 'Neighbours rescued' },
  flyover: true,
  intro: [M('They’re done hiding. Saucers over Main Street.'), F('They’re beaming people up. Run through the beams to pull them out.')],
  onSection: {
    abduction: [F('Beam on your left! Go go go.')],
    'saucer-sweep': [M('Umbrella up. Show them what Agency nylon can do.')],
    'wifi-march': [A('FREE WI-FI NOW!'), F('That march is half Grabbers. Arms up, blend in.')],
    'rush-traffic': [M('Traffic’s fleeing downtown. Don’t be roadkill.')],
    'x-weave': [F('This is the hard part. Weave!')],
    convoy: [M('Convoy heading our way. Hop on.')],
    newsstands: [F('Newsstands. Hop across. Nobody reads them anyway.')],
    'first-contact~m': [M('More Grabbers in the crowd. Bad hats are the tell.')],
    'dt-billboard-run': [F('Ad canyon. Stay low, then get up on the trucks.')],
  },
  bossIntro: [M('The Jumbotron: hypnotic ads, broadcast city-wide.'), F('Dodge the truck, then ride it up and pull the plug.')],
  bossWin: [A('Please… one more ad…'), M('Screen’s dark. People are waking up.'), Y('That woman is eating her phone.'), F('She’ll be fine.')],
  outro: [F('Tracking a Grabber supply run into a kitchen.'), M('Shrink time, rookie.'), Y('Again?!')],
};

const CH4: Chapter = {
  n: 4,
  title: 'Snack Heist',
  goal: { kind: 'pop', target: 8, label: 'Snack thieves popped' },
  intro: [F('They’re stockpiling snacks for the invasion.'), M('Nobody conquers a planet on an empty stomach.')],
  onSection: {
    'price-tags': [Y('Seven ninety-nine for cereal?!'), F('Inflation’s theirs too. Climb the tags.')],
    shrinkflation: [M('Same box, thirty percent air. Unforgivable.')],
    'self-checkout': [A('UNEXPECTED ITEM IN RUNNING AREA.'), F('That’s you. Arms up, remove yourself from the item.')],
    'scout-raid~m': [F('Scouts with snacks. Pop them, keep the snacks.')],
    'x-kitchen-gauntlet': [M('Countertop chaos. Keep moving!')],
    toaster: [Y('Is the toaster on?'), F('Don\u2019t find out.')],
    'x-rc-weave': [M('RC cars, scout pilots. Weave!')],
  },
  bossIntro: [A('Update 3 of 47. Please wait.'), F('The fridge is their pantry. Slam that door from the side.')],
  bossWin: [A('Factory… reset…'), M('Pantry’s shut. They’ll be hungry.'), F('And hungry aliens get sloppy. They’re heading for your street.')],
  outro: [Y('My street?'), M('Your street. Big ship. Very rude.'), F('Out the pet door, rookie. One more run.')],
};

const CH5: Chapter = {
  n: 5,
  title: 'Home Stretch',
  goal: { kind: 'rescue', target: 5, label: 'Neighbours rescued' },
  mothership: true,
  intro: [Y('Is that… over my house?'), M('The Mothership. And it’s plugged into something.'), F('Get your neighbours out before it leaves.')],
  onSection: {
    abduction: [F('They’re taking the whole block!')],
    'x-air-switch': [M('Hard part. Jump, switch, land on the jam.')],
    'x-convoy-hop': [F('Two convoys. Hop between them.')],
    'agency-drop': [M('Last mallet in the van. Make it count.')],
    'saucer-sweep': [F('Beams everywhere. Umbrella up!')],
    'x-zigzag': [M('Zig. Zag. Don\u2019t think, run.')],
    'x-roofline': [F('Last roofline before your house. No brakes!')],
  },
  bossIntro: [M('There’s its power source. Your bills. ALL of them.'), F('They’re coming for you. Slide through the envelopes!')],
  bossWin: [Y('Paid. In. Full.'), M('Power’s out. The ship’s leaving!'), F('INVASION CANCELLED. Nice work, Agent.'), Y('Agent?'), M('Welcome to the Agency. Cool down. You earned it.')],
  outro: [],
};

const chapterStage = (st: StageDef, chapter: Chapter, sections: Section[], extra: Partial<StageDef> = {}): StageDef => ({
  ...st,
  id: `ch${chapter.n}`,
  name: `${chapter.n}. ${chapter.title}`,
  kicker: `Chapter ${chapter.n} · ${chapter.goal.target} ${chapter.goal.label.toLowerCase()}`,
  sections,
  bossBeats: 110,
  chapter,
  ...extra,
});

const downtown = DOWNTOWN.length ? { env: 'downtown' as const, baseSpeed: 13, bpm: 124 } : {};
const kitchen = { env: 'kitchen' as const, bpm: 124 };

/** One pass of the story: five chapters, each about five minutes. */
export const STORY: StageDef[] = [
  // Chapter 1, paced like a workout: build, a breather with a choice, sprints broken by moments
  // that ask for something else (freeze, push, side-on), then the boss.
  chapterStage(base('residential'), CH1, secs(
    'out-the-door', 'first-contact', 'act-natural', 'notes', 'two-way', 'the-offer',
    'salesman', 'grabber-wave', 'hedge-tops', 'back-yards', 'runaway', 6,
    'double-parked', 'jump-start', 'agency-drop', 'zombies', 'cold-brew', 6,
    'traffic-jam', 'act-natural-2', 'grabber-wave~m', 'backyard-bounce', 'roof-hop', 6,
    'first-contact~m', 'convoy', 'rush-hour', 8,
  ), { boss: 'salesman' }),
  chapterStage(base('living'), CH2, secs(
    // Same workout shape as Chapter 1, with the living room's own moments.
    'floor-level', 'scout-raid', 'cat-nap', 'popups', 'toy-race', 'still-watching',
    'pillow-fort', 'tiny-stack', 'cushion-hop', 'remote', 6,
    'sock-heist', 'teddy-jam', 'toy-train', 'cookie-wall', 'scout-raid~m', 'mug-alley', 6,
    'armrest', 'cat-nap-2', 'sock-heist~m', 'ad-storm', 'charger-dash', 6,
    'toy-race~m', 'tiny-stack~m', 'book-stairs', 8,
  ), { boss: 'tv' }),
  chapterStage({ ...base('residential'), ...downtown, specialName: 'Lost parcel', specialKind: 'parcel' }, CH3, secs(
    'dt-intro', 'abduction', 'rush-traffic', 'billboards', 6, 'wifi-march', 'saucer-sweep', 'abduction~m', 'newsstands', 6,
    'scaffolding', 'convoy', 'drones', 'first-contact~m', 6, 'dt-rush', 'abduction', 'x-weave', 'dt-billboard-run', 6,
    'traffic-jam', 'billboards~m', 'wifi-march~m', 'saucer-sweep~m', 6, 'rush-traffic~m', 'drones~m', 'newsstands~m', 'convoy~m', 8,
  ), { boss: 'jumbotron' }),
  chapterStage({ ...base('living'), ...kitchen }, CH4, secs(
    'k-intro', 'scout-raid~m', 'price-tags', 'orange-roll', 6, 'shrinkflation', 'tiny-stack~m', 'self-checkout', 'toy-race~m', 6,
    'toaster', 'sock-heist', 'x-kitchen-gauntlet', 'popups~m', 6, 'toy-train~m', 'scout-raid', 'x-train-switch', 'x-rc-weave', 6,
    'price-tags~m', 'orange-roll~m', 'shrinkflation~m', 'self-checkout~m', 6, 'toaster~m', 'tightrope', 'pillow-fort', 'armrest', 8,
  ), { boss: 'fridge' }),
  chapterStage({ ...base('residential'), dusk: true }, CH5, secs(
    'out-the-door~m', 'abduction', 'x-grabber-gauntlet', 6, 'saucer-sweep', 'x-air-switch', 'abduction~m', 'traffic-jam~m', 6,
    'agency-drop', 'x-convoy-hop', 'grabber-wave', 6, 'abduction', 'x-weave', 'x-zigzag', 'x-roofline', 'convoy~m', 6,
    'two-way', 'runaway', 'backyard-bounce', 'grabber-wave~m', 6, 'saucer-sweep~m', 'x-duck-jump-switch', 'fence-grind~m', 'bus-stop', 8,
  ), { boss: 'bills', after: COOL_DOWN }),
];

const LOOP_LINES: RadioLine[][] = [
  [M('They\u2019re back. And they brought friends.'), F('Wave two. Same streets, angrier aliens.')],
  [F('Wave three. They\u2019ve been studying your moves.'), M('So make new ones.')],
  [M('Another wave. Do these people never give up?'), F('They\u2019re aliens, Monday. They have time.')],
];

/**
 * The story never ends: after chapter 5 it loops, "the invasion returns", harder each
 * time: expert patterns woven in, bigger goals, tougher bosses, faster pace (the sim's
 * pace keeps climbing in unlimited runs).
 */
export function storyStage(n: number): StageDef {
  const loop = Math.floor(n / STORY.length);
  const st = STORY[n % STORY.length];
  if (loop === 0) return st;
  const ch = st.chapter!;
  const pool = st.setting === 'outdoor' ? EXPERT_OUT : EXPERT_IN;
  const out: Section[] = [];
  let k = 0;
  for (const s of st.sections) {
    out.push(s);
    // After each breather, extra expert patterns (more each loop).
    if (s.id.startsWith('breather')) for (let i = 0; i < Math.min(3, loop); i++) {
      const x = pool[(n * 3 + k++) % pool.length];
      out.push(mirrored(x, `${x.id}~L${loop}-${k}`));
    }
  }
  const lines = LOOP_LINES[(loop - 1) % LOOP_LINES.length];
  return {
    ...st,
    id: `${st.id}-L${loop}`,
    name: `${ch.n}. ${ch.title} · wave ${loop + 1}`,
    kicker: `Wave ${loop + 1} · ${ch.goal.target + 2 * loop} ${ch.goal.label.toLowerCase()}`,
    sections: out,
    bossExtraHp: Math.min(3, loop),
    chapter: { ...ch, goal: { ...ch.goal, target: ch.goal.target + 2 * loop }, intro: n % STORY.length === 0 ? [...lines, ...ch.intro.slice(-1)] : ch.intro },
  };
}

// ---------------------------------------------------------------- reactions

/** Lines the agents pick from when things happen (any chapter). */
export const RADIO_POOLS: Record<'firstPop' | 'streak' | 'stumble' | 'caught' | 'rescue' | 'abducted' | 'goal' | 'grind' | 'power', RadioLine[]> = {
  firstPop: [F('Nice stomp, rookie.'), M('One down. Several billion to go.')],
  streak: [M('You’re a natural.'), F('Five more for the wall of fame.'), M('Monday owes me five bucks.'), F('Pop pop pop. I love this job.')],
  stumble: [F('Shake it off!'), M('Eyes up, rookie.'), F('That one’s going in the report.'), M('Walk it off. Faster.')],
  caught: [M('The Late Fee got you. Classic.'), F('Pay up and keep moving.')],
  rescue: [F('That’s one neighbour back.'), M('Put her down gently. She’s a dentist.'), F('He says thanks. Also: your lawn needs mowing.')],
  abducted: [M('We lost one. Keep moving!'), F('We’ll get him back. Probably.')],
  goal: [M('Objective complete. Show-off.'), F('Mission goal: done. The rest is gravy.')],
  grind: [F('Grind it! Agency-approved.')],
  power: [M('Gear up!'), F('Agency supply. Sign for it later.')],
};

export const SPEAKER: Record<RadioLine['who'], { name: string; color: string; initial: string }> = {
  monday: { name: 'Agent Monday', color: '#1a2230', initial: 'M' },
  friday: { name: 'Agent Friday', color: '#3a3f45', initial: 'F' },
  you: { name: 'You', color: '#2f6fb0', initial: '!' },
  alien: { name: '???', color: '#5f9a7a', initial: '?' },
};
