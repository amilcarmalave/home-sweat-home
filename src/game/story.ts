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

const LISTS = [RESIDENTIAL, LIVING, DOWNTOWN, KITCHEN, ALIENS_OUT, ALIENS_IN, EXPERT_OUT, EXPERT_IN];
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
  },
  bossIntro: [M('That salesman again. His pitch is 90 % static.'), F('Get behind his cart. Stomp the clipboard.')],
  bossWin: [Y('He… he peeled.'), M('IT WAS ALIENS ALL ALONG. It’s always aliens.'), F('The ads, the bills, the gutters: all theirs.')],
  outro: [F('A saucer just tagged you, rookie. Hang on.'), M('Don’t fight the shrink. We’ll get you inside.')],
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

export const STORY: StageDef[] = [
  chapterStage(base('residential'), CH1, secs('out-the-door', 'first-contact', 'notes', 'two-way', 6, 'salesman', 'grabber-wave', 'hedge-tops', 6, 'agency-drop', 'traffic-jam', 'bus-stop', 8), { boss: 'salesman' }),
  chapterStage(base('living'), CH2, secs('floor-level', 'scout-raid', 'popups', 'toy-race', 6, 'pillow-fort', 'tiny-stack', 'tightrope', 6, 'sock-heist', 'toy-train', 'cookie-wall', 'scout-raid~m', 8), { boss: 'tv' }),
  chapterStage({ ...base('residential'), ...downtown, specialName: 'Lost parcel', specialKind: 'parcel' }, CH3, secs('dt-intro', 'abduction', 'rush-traffic', 'billboards', 6, 'wifi-march', 'saucer-sweep', 'abduction~m', 6, 'scaffolding', 'convoy', 'x-weave', 'drones', 8), { boss: 'jumbotron' }),
  chapterStage({ ...base('living'), ...kitchen }, CH4, secs('k-intro', 'scout-raid~m', 'price-tags', 'orange-roll', 6, 'shrinkflation', 'tiny-stack~m', 'self-checkout', 6, 'toaster', 'x-kitchen-gauntlet', 'x-train-switch', 8), { boss: 'fridge' }),
  chapterStage({ ...base('residential'), dusk: true }, CH5, secs('out-the-door~m', 'abduction', 'x-grabber-gauntlet', 6, 'saucer-sweep', 'x-air-switch', 'abduction~m', 6, 'agency-drop', 'x-convoy-hop', 'x-weave', 8), { boss: 'bills', after: COOL_DOWN }),
];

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
