/**
 * Story mode: "The Invasion". Every modern annoyance is alien tech softening
 * us up. On your morning jog you pop a Grabber by accident, and two agents in
 * black suits, Agent Monday and Agent Friday, draft you on the spot. Five
 * chapters, each a place with a goal, a radio script and a boss whose mask
 * comes off. Getting caught costs points, never the run.
 */
import { LIVING, RESIDENTIAL, STAGES, mirrored, rest, type Chapter, type Lane, type RadioLine, type Section, type SectionBuilder, type StageDef } from './content';
import { ALIENS_IN, ALIENS_OUT, EXPERT_IN, EXPERT_OUT } from './patterns';
import { COOL_DOWN, DOWNTOWN, KITCHEN } from './session';

/** Up onto the roofs in all three lanes: ramp, carport, ramp, then 40 m of rooftop 5.8 m up. Returns the end beat. */
function roofRoute(s: SectionBuilder, beat: number, indoor: boolean): number {
  let end = beat;
  for (const lane of [-1, 0, 1] as const) {
    const e1 = s.chain(lane, beat, ['rampHi', indoor ? 'shelf' : 'carport'], { coins: lane === 0 });
    const e2 = s.chain(lane, e1, ['rampHi'], { y: 2.9, coins: lane === 0 });
    end = s.chain(lane, e2, [indoor ? 'shelfTop' : 'roofTop', indoor ? 'shelfTop' : 'roofTop'], { coins: false });
  }
  return end;
}

/** Coins down the glide path off a 5.8 m edge: arms out and you sink through them. */
function glideCoins(s: SectionBuilder, beat: number, lanes: Lane[]) {
  lanes.forEach((lane, k) => s.coins(lane, beat + k, 2, { y: Math.max(0.2, 6.6 - k * 0.75), step: 0.4 }));
}

/**
 * Chapter 1's set pieces. Each is a new move done at full speed, never a stop:
 * strike a pose through a wall, shield, punch, sprint from something, glide off a roof,
 * hit moves on the beat. (Beats are 6 m here.)
 */
const MOMENTS_OUT: Section[] = [
  {
    // The neighbours' topiary hedge has people-shaped holes in it. Be the shape.
    id: 'topiary',
    title: 'Topiary',
    beats: 20,
    build: (s) => {
      s.coins(0, 1, 4);
      s.moment(6, { kind: 'pose', pose: 'up', who: 'hedge', label: 'TOPIARY TREE' });
      s.coins(0, 7.5, 4);
      s.moment(13, { kind: 'pose', pose: 'out', who: 'hedge', label: 'TOPIARY SCARECROW' });
      s.ob('bins', -1, 17);
      s.arcOver(-1, 17);
    },
  },
  {
    // A Neighbourhood Watch laser fence scanning for lawn ornaments. Be a lawn ornament.
    id: 'watch-scan',
    title: 'Neighbourhood Watch',
    beats: 22,
    build: (s) => {
      s.moment(4, { kind: 'pose', pose: 'crouch', who: 'laser', label: 'JUST A GNOME' });
      s.coins(0, 5, 4);
      s.moment(10, { kind: 'pose', pose: 'out', who: 'laser', label: 'JUST A SCARECROW' });
      s.coins(0, 11, 4);
      s.moment(16, { kind: 'pose', pose: 'up', who: 'laser', label: 'JUST A TREE' });
      s.ob('boxes', 1, 19);
    },
  },
  {
    // Grabbers fire nets down the whole street. You can't dodge a whole street: shield.
    id: 'net-volley',
    title: 'Net volley',
    beats: 22,
    build: (s) => {
      s.coins(0, 1, 6);
      for (const b of [6, 11, 15]) for (const l of [-1, 0, 1] as const) s.mover('net', l, b, -14);
      s.coins(-1, 7, 6);
      s.mover('net', 1, 18, -14);
      s.mover('net', 0, 19, -14);
      s.coins(-1, 17, 4);
    },
  },
  {
    // Cardboard Grabbers ("I AM A REAL HUMAN") blocking the road. Punch them flat.
    id: 'cardboard-daves',
    title: 'Cardboard Daves',
    beats: 22,
    build: (s) => {
      s.ob('decoy', 0, 4);
      s.coins(0, 5, 3);
      s.ob('decoy', -1, 8);
      s.ob('decoy', 1, 8);
      s.ob('bins', 0, 8);
      s.arcOver(0, 8);
      for (const l of [-1, 0, 1] as const) s.ob('decoy', l, 13);
      s.coins(0, 14, 4);
      s.ob('decoy', 0, 18);
      s.ob('decoy', -1, 18.5);
      s.ob('note', 1, 18);
    },
  },
  {
    // A supply drop: boxing gloves. Copy the move (punch!) to put them on, then smash through.
    id: 'agency-gloves',
    title: 'Agency gloves',
    beats: 22,
    build: (s) => {
      s.power(0, 3, 'gloves');
      s.ob('boxes', 0, 8);
      s.ob('bins', 0, 10);
      for (const l of [-1, 0, 1] as const) s.ob('decoy', l, 13);
      s.ob('boxes', 0, 16);
      s.ob('bins', -1, 17);
      s.ob('bins', 1, 17);
      s.coins(0, 17, 6);
    },
  },
  {
    // A Grabber on a ride-on mower, flat out, right behind you. Sprint! (run in place hard)
    id: 'mower-chase',
    title: 'Runaway mower!',
    beats: 30,
    build: (s) => {
      s.moment(0, { kind: 'pursuit', who: 'mower', amount: 28 });
      s.coins(0, 2, 8);
      s.ob('boxes', 0, 8);
      s.arcOver(0, 8);
      s.ob('bins', -1, 12);
      s.ob('bins', 1, 12);
      s.coins(-1, 14, 6);
      s.ob('note', -1, 18);
      s.ob('dog', 0, 22);
      s.coins(1, 21, 6);
      s.ob('sprinkler', 1, 26);
    },
  },
  {
    // Up onto the rooftops, across the alley, then jump off the end and glide down over the street.
    id: 'roof-glide',
    title: 'Rooftop glide',
    beats: 32,
    build: (s) => {
      const top = roofRoute(s, 1, false);
      s.ob('chimney', -1, top - 7, { y: 5.8 });
      s.ob('ac', 1, top - 5, { y: 5.8 });
      s.ob('chimney', 1, top - 2.5, { y: 5.8 });
      s.coins(0, top - 6, 4, { y: 5.8 });
      glideCoins(s, top + 0.6, [0, 0, -1, -1, 0, 1, 1, 0, 0]);
    },
  },
  {
    // A street party. Hit the moves on the floor, on the beat.
    id: 'block-party',
    title: 'Block party',
    beats: 22,
    build: (s) => {
      s.moment(3, { kind: 'dance', steps: 'L.R.LRJ.C.U.O.PPS' });
      s.coins(0, 1, 3);
    },
  },
  {
    // Monday makes the offer while you run; you answer with your feet.
    id: 'the-offer',
    title: 'The offer',
    beats: 22,
    build: (s) => {
      s.coins(0, 2, 6, { step: 1 });
      s.moment(14, { kind: 'choice', id: 'offer', left: 'I HAVE A|MEETING AT 9', right: "FINE.|I'M IN." });
      s.coins(-1, 15, 4);
      s.coins(1, 15, 4);
    },
  },
];

/** Chapter 2's set pieces, at 1/30 scale in the living room (beats are 6.25 m). */
const MOMENTS_IN: Section[] = [
  {
    // The oldest game in the house: the floor is lava. One safe lane at a time, and it moves.
    id: 'floor-is-lava',
    title: 'The floor is lava!',
    beats: 26,
    build: (s) => {
      s.moment(2, { kind: 'lava', amount: 22, rate: 2 });
      s.ob('book', -1, 9);
      s.ob('book', 1, 15);
      s.coins(0, 1, 3);
    },
  },
  {
    // Again, faster: a new lane every beat.
    id: 'lava-2',
    title: 'Lava, faster',
    beats: 20,
    build: (s) => {
      s.moment(2, { kind: 'lava', amount: 16, rate: 1 });
      s.coins(0, 1, 3);
    },
  },
  {
    // Mittens has decided you are a toy. Sprint for the sofa!
    id: 'cat-chase',
    title: 'Mittens!',
    beats: 30,
    build: (s) => {
      s.moment(0, { kind: 'pursuit', who: 'cat', amount: 28 });
      s.coins(0, 2, 8);
      s.ob('cable', 0, 8);
      s.arcOver(0, 8);
      s.ob('book', -1, 12);
      s.ob('popup', 1, 14);
      s.coins(1, 15, 6);
      s.ob('toycar', 0, 19);
      s.ob('cable', -1, 23);
      s.ob('cable', 1, 23);
      s.coins(0, 24, 4);
    },
  },
  {
    // Scouts with a foam-dart turret, firing down every lane. Shield!
    id: 'dart-volley',
    title: 'Foam darts',
    beats: 22,
    build: (s) => {
      s.coins(0, 1, 6);
      for (const b of [5, 9, 12, 15]) for (const l of [-1, 0, 1] as const) s.mover('dart', l, b, -16);
      s.coins(1, 6, 8);
      s.mover('dart', -1, 18, -16);
      s.mover('dart', 0, 18.5, -16);
    },
  },
  {
    // Houses of cards across the rug. Punch straight through.
    id: 'card-house',
    title: 'House of cards',
    beats: 22,
    build: (s) => {
      s.ob('cardwall', 0, 4);
      s.coins(0, 5, 3);
      for (const l of [-1, 1] as const) s.ob('cardwall', l, 8);
      s.ob('cable', 0, 8);
      s.arcOver(0, 8);
      for (const l of [-1, 0, 1] as const) s.ob('cardwall', l, 12);
      s.coins(0, 13, 4);
      for (const l of [-1, 0, 1] as const) s.ob('cardwall', l, 17);
    },
  },
  {
    // A blanket fort with people-shaped doors. Fit through each one.
    id: 'blanket-fort',
    title: 'Blanket fort',
    beats: 24,
    build: (s) => {
      s.moment(4, { kind: 'pose', pose: 'up', who: 'blanket', label: 'FORT APPROVED' });
      s.coins(0, 5, 3);
      s.moment(9, { kind: 'pose', pose: 'shield', who: 'blanket', label: 'SECRET HANDSHAKE' });
      s.coins(0, 10, 3);
      s.moment(14, { kind: 'pose', pose: 'crouch', who: 'blanket', label: 'TINY DOOR' });
      s.coins(0, 15, 3);
      s.moment(19, { kind: 'pose', pose: 'out', who: 'blanket', label: 'GRAND ENTRANCE' });
    },
  },
  {
    // Up the bookshelf, along the top, off the end: arms out, glide down to the rug.
    id: 'shelf-glide',
    title: 'Bookshelf glide',
    beats: 32,
    build: (s) => {
      const top = roofRoute(s, 1, true);
      s.power(0, top - 7, 'plane', 6.3);
      s.ob('mug', -1, top - 4, { y: 5.8 });
      s.coins(0, top - 3, 4, { y: 5.8 });
      glideCoins(s, top + 0.6, [0, 1, 1, 0, -1, -1, 0, 0, 0]);
    },
  },
  {
    // The TV's jingle: copy the moves on the beat.
    id: 'tv-jingle',
    title: 'Jingle time',
    beats: 22,
    build: (s) => {
      s.moment(3, { kind: 'dance', steps: 'U.O.U.O.L.R.J.C.PPS' });
      s.coins(0, 1, 3);
    },
  },
  {
    // A toy boxing-glove set: punch to put them on, then box your way through the toys.
    id: 'toy-gloves',
    title: 'Toy gloves',
    beats: 22,
    build: (s) => {
      s.power(0, 3, 'gloves');
      s.ob('toycar', 0, 8);
      s.ob('book', 0, 10);
      for (const l of [-1, 0, 1] as const) s.ob('cardwall', l, 13);
      s.ob('toycar', -1, 16);
      s.ob('toycar', 1, 16);
      s.ob('book', 0, 18);
      s.coins(0, 17, 6);
    },
  },
  {
    // The Smart TV asks the question while you run. Answer with your feet.
    id: 'still-watching',
    title: 'Are you still watching?',
    beats: 22,
    build: (s) => {
      s.coins(0, 2, 6, { step: 1 });
      s.moment(14, { kind: 'choice', id: 'watching', left: 'YES', right: 'NO' });
      s.coins(-1, 15, 4);
      s.coins(1, 15, 4);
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
    salesman: [Y('Is that the guy who sold my neighbour gutters?'), M('Keep an eye on him.')],
    runaway: [F('Runaway cart. Jump it. Grabbers love supermarkets.')],
    zombies: [Y('Are those people or Grabbers?'), M('Phone zombies. Human. Mostly.')],
    'cold-brew': [F('The Church of Cold Brew is a front. Arms up, decline politely.')],
    topiary: [Y('Why does the hedge have a hole shaped like a person?'), F('Grabber security. Be the shape.')],
    'watch-scan': [A('NEIGHBOURHOOD WATCH. SCANNING FOR: LAWN ORNAMENTS.'), M('So be a lawn ornament. Gnome, scarecrow, tree.')],
    'net-volley': [F('Nets! You can’t dodge a whole street. Shield!')],
    'cardboard-daves': [Y('Is that… a cardboard Dave?'), M('Decoys. Punch them. They’re cardboard. Mostly.')],
    'agency-gloves': [M('Supply drop! Agency gloves.'), F('Throw a punch to put them on. Then everything’s cardboard.')],
    'mower-chase': [Y('Is that a Grabber on a ride-on mower?'), F('He’s mowing people now. SPRINT!')],
    'roof-glide': [M('Up the ramps. We’re taking the roofs.'), F('At the end: jump, arms out. You’ll glide. Trust me.'), Y('WILL I?')],
    'block-party': [F('Block party. The Grabbers can’t dance.'), M('Prove it. Hit the moves on the beat.')],
    'the-offer': [M('Keep running, rookie. We need to talk.'), M('The Agency wants you. Left or right, your call.')],
  },
  moments: {
    poseOk: [F('Perfect fit.'), M('Very convincing. Unsettlingly so.')],
    poseFail: [A('SHAPE MISMATCH. ALSO: RUDE.'), F('Wrong shape, rookie. Look at the hole!')],
    chase: [F('Sprint! Run in place, hard!')],
    chaseClose: [Y('It’s RIGHT behind me!'), M('Then run faster. That’s how running works.')],
    chaseEscaped: [F('He’s run out of lawn. And petrol.')],
    glide: [F('Look at you. A flying squirrel in trainers.')],
    blocked: [M('Blocked! Agency shield technique. You’re a natural.')],
    punch: [F('POW. Cardboard Dave is no more.')],
    mimic: [M('Copy the move on the box. That switches it on.')],
    dance: [F('Floor moves! On the beat, rookie.')],
    danceDone: [M('The Grabbers are… clapping? Weird.')],
  },
  choices: {
    offer: [
      [M('Your meeting is cancelled.'), Y('Since when?'), M('Since the Grabbers ate your calendar. You’re in.')],
      [M('Silence. I’ll take that as a yes.')],
      [F('Knew it. Welcome aboard, rookie.'), M('Paperwork later. Run now.')],
    ],
  },
  bossIntro: [M('That salesman again. He doesn’t take no for an answer.'), F('So say it three ways: shield the paperwork, punch the pen, stomp the clipboard.')],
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
    popups: [M('Every pop-up hides a scout. Don’t click anything.')],
    remote: [M('The remote. Every house has one, nobody knows where it is.')],
    'mug-alley': [Y('Who leaves this many mugs on the floor?'), F('You do.')],
    'ad-storm': [M('Ad storm! Duck everything with a fake X.')],
    'floor-is-lava': [Y('Why is the rug glowing?'), F('Scout tech. The floor is lava. Literally.'), M('Stay on the safe lane. It moves.')],
    'lava-2': [F('Faster this time. Every beat.')],
    'cat-chase': [Y('Mittens! It’s me!'), M('You’re a crumb with legs. SPRINT for the sofa!')],
    'dart-volley': [F('Foam darts. At this size they’re missiles. Shield!')],
    'card-house': [M('Houses of cards. Punch through. Don’t think about the metaphor.')],
    'blanket-fort': [Y('My blanket fort!'), F('Scouts moved in. Fit through the doors.')],
    'shelf-glide': [M('Up the bookshelf. Paper plane on top.'), F('Or just jump off and glide. Arms out!')],
    'tv-jingle': [A('♪ SMART TV, SMART TV ♪'), F('Copy the moves on the beat. It hates that.')],
    'toy-gloves': [M('Toy boxing gloves. Punch to put them on.')],
    'still-watching': [F('The TV’s talking to you. Keep running.'), A('ARE YOU STILL WATCHING?')],
  },
  moments: {
    poseOk: [F('Fits like a glove.'), M('The scouts love a door they can’t fit through.')],
    poseFail: [Y('Ow. Blanket burn.'), F('Match the shape, rookie!')],
    chase: [F('Mittens! SPRINT! Run in place, hard!')],
    chaseClose: [A('…mrrrp?'), Y('She’s RIGHT behind me!')],
    chaseEscaped: [M('She’s found a sunbeam. You’re safe. For now.')],
    lava: [F('The floor is lava! Safe lane only!')],
    lavaBurn: [Y('HOT HOT HOT'), M('Safe lane, rookie. The blue one.')],
    lavaDone: [F('Not even warm. Nice feet.')],
    glide: [Y('I’m gliding!'), F('Tissue-assisted. Very elegant.')],
    blocked: [M('Blocked! Darts can’t beat forearms.')],
    punch: [F('KAPOW. Fifty-two card pickup.')],
    mimic: [M('Copy the move on the toy box. That switches it on.')],
    dance: [F('Copy the moves on the floor, on the beat.')],
    danceDone: [A('…the jingle… was mine…'), M('It’s rattled. Good.')],
  },
  choices: {
    watching: [
      [A('GREAT! AUTOPLAYING 14 MORE EPISODES.'), F('Wrong answer, rookie.')],
      [A('I’LL ASSUME YES.'), M('Silence never works with these things.')],
      [A('…'), M('It’s sulking. Good. Sulking TVs make mistakes.')],
    ],
  },
  bossIntro: [M('The Smart TV is their relay. Kill the signal.'), F('It’ll make you copy it, then autoplay at you. Shield bounces it back.'), M('Last bar: climb the books, hit the power button.')],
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
  // Chapter 1: running and dodging, broken up by new moves at full speed (strike a pose,
  // shield, punch, sprint from the mower, glide off the roofs, moves on the beat), then the boss.
  chapterStage(base('residential'), CH1, secs(
    'out-the-door', 'first-contact', 'topiary', 'notes', 'two-way', 'the-offer',
    'salesman', 'net-volley', 'hedge-tops', 'cardboard-daves', 'runaway', 6,
    'mower-chase', 'double-parked', 'agency-gloves', 'zombies', 'watch-scan', 6,
    'block-party', 'roof-glide', 'grabber-wave', 'cold-brew', 6,
    'first-contact~m', 'net-volley~m', 'convoy', 'rush-hour', 8,
  ), { boss: 'salesman' }),
  // Chapter 2: the living room's own versions: the floor is lava, Mittens, foam darts, cards,
  // the blanket fort, a glide off the bookshelf, the TV's jingle.
  chapterStage(base('living'), CH2, secs(
    'floor-level', 'scout-raid', 'floor-is-lava', 'popups', 'toy-race', 'still-watching',
    'pillow-fort', 'card-house', 'blanket-fort', 'remote', 6,
    'cat-chase', 'sock-heist', 'dart-volley', 'toy-gloves', 'mug-alley', 6,
    'tv-jingle', 'lava-2', 'shelf-glide', 'ad-storm', 6,
    'toy-race~m', 'dart-volley~m', 'book-stairs', 8,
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
