/**
 * The invasion and the expert tier. Alien sections put the Grabbers in your
 * way to be fought (stomped, bonked, toppled, bounced) and neighbours to be
 * rescued; expert sections need a move every half second or so, the way a
 * hard runner does. The dealer only deals expert sections late in a run.
 */
import type { Lane, Section } from './content';

const all: Lane[] = [-1, 0, 1];

// ---------------------------------------------------------------- aliens, outdoors

export const ALIENS_OUT: Section[] = [
  {
    id: 'first-contact',
    title: 'Delivery for… you?',
    beats: 16,
    build: (s) => {
      // Grabbers walk at you in terrible disguises: jump on them (or step round).
      s.mover('grabber', 0, 5, -3);
      s.coins(0, 2, 4);
      s.mover('grabber', -1, 10, -4);
      s.mover('grabber', 1, 10, -4);
      s.coins(0, 9, 4);
      s.mover('car', 0, 14, -9);
    },
  },
  {
    id: 'grabber-wave',
    title: 'Grabber wave',
    beats: 18,
    build: (s) => {
      s.mover('grabber', -1, 3, -4);
      s.mover('grabber', 0, 5, -4);
      s.mover('grabber', 1, 7, -4);
      s.coins(1, 2, 4);
      // Three of them in one coat: slide under and it topples.
      s.ob('grabstack', 0, 11);
      s.coins(0, 10, 3, { y: -0.35 });
      s.mover('car', -1, 12, -9);
      s.mover('car', 1, 13, -9);
      s.mover('grabber', 0, 16, -5);
    },
  },
  {
    id: 'abduction',
    title: 'Abduction in progress!',
    beats: 18,
    build: (s) => {
      // Run through the beams to pull your neighbours out; dodge the saucer sweeping at you.
      s.ob('abductee', 1, 4);
      s.mover('beam', 0, 7, -5);
      s.ob('abductee', -1, 10);
      s.mover('grabber', 0, 11, -4);
      s.mover('beam', 1, 13, -5);
      s.ob('abductee', 0, 16);
      s.coins(-1, 2, 5);
    },
  },
  {
    id: 'saucer-sweep',
    title: 'Saucer sweep',
    beats: 18,
    build: (s) => {
      // The Agency drops an umbrella: arms up under a beam bounces it back at the saucer.
      s.power(0, 1.5, 'umbrella');
      s.mover('beam', 0, 5, -6);
      s.mover('beam', -1, 8, -6);
      s.mover('beam', 1, 11, -6);
      s.mover('beam', 0, 14, -6);
      s.coins(1, 3, 6);
      s.coins(-1, 10, 6);
    },
  },
  {
    id: 'agency-drop',
    title: 'Agency supply drop: MALLET',
    beats: 18,
    build: (s) => {
      // A mallet, then a swarm: arms up bonks everything in your lane.
      s.power(0, 1.5, 'mallet');
      for (const [lane, beat] of [[0, 5], [-1, 6], [1, 7], [0, 8.5], [1, 10], [-1, 11], [0, 12.5], [1, 14]] as [Lane, number][]) s.mover('grabber', lane, beat, -4);
      s.ob('grabstack', -1, 15);
      s.coins(0, 4, 10);
    },
  },
];

// ---------------------------------------------------------------- aliens, indoors

export const ALIENS_IN: Section[] = [
  {
    id: 'scout-raid',
    title: 'Scout raid',
    beats: 16,
    build: (s) => {
      // Scouts your size on toy cars: stomp them off.
      s.mover('scout', 0, 4, -8);
      s.mover('scout', 1, 7, -9);
      s.mover('scout', -1, 9, -9);
      s.coins(-1, 2, 4);
      s.mover('scout', 0, 12, -10);
      s.mover('scout', 1, 12, -10);
      s.coins(-1, 11, 4);
    },
  },
  {
    id: 'sock-heist',
    title: 'The sock heist',
    beats: 18,
    build: (s) => {
      // Little saucers are beaming up the laundry. Dodge them, or bring the umbrella.
      s.power(1, 1.5, 'umbrella');
      s.mover('beam', 0, 5, -6);
      s.mover('beam', 1, 8, -6);
      s.special(-1, 10, 0.4);
      s.mover('beam', -1, 12, -6);
      s.mover('scout', 0, 14, -9);
      s.coins(-1, 3, 5);
    },
  },
  {
    id: 'tiny-stack',
    title: 'Three scouts, one coat',
    beats: 14,
    build: (s) => {
      s.ob('grabstack', 0, 4);
      s.ob('grabstack', 1, 4);
      s.coins(0, 3, 3, { y: -0.35 });
      s.power(-1, 6, 'mallet');
      s.mover('scout', -1, 9, -8);
      s.mover('scout', 0, 10, -8);
      s.mover('scout', -1, 12, -8);
    },
  },
];

// ---------------------------------------------------------------- expert, outdoors

export const EXPERT_OUT: Section[] = [
  {
    id: 'x-weave',
    title: 'Rush-hour weave',
    beats: 16,
    expert: true,
    build: (s) => {
      // Two lanes closed by oncoming traffic, switching sides every 1.5 beats: weave.
      const closed: Lane[][] = [[0, 1], [-1, 0], [0, 1], [-1, 0], [0, 1], [-1, 0]];
      closed.forEach((lanes, i) => lanes.forEach((l) => s.mover('car', l, 2 + i * 1.5, -9)));
      [-1, 1, -1, 1, -1, 1].forEach((l, i) => s.coins(l as Lane, 1.6 + i * 1.5, 2, { step: 0.3 }));
    },
  },
  {
    id: 'x-air-switch',
    title: 'Air switch',
    beats: 16,
    expert: true,
    build: (s) => {
      // A pile across the road (jump), and land one lane right on the moving jam: the
      // road under it fills with traffic.
      for (const l of all) s.ob('boxes', l, 4);
      s.convoy(1, 4.4, ['car', 0.3, 'car', 0.3, 'van', 0.3, 'car', 0.3, 'car'], 4);
      s.mover('car', 0, 6.5, -10);
      s.mover('car', -1, 7, -10);
      s.mover('bus', 0, 10, -8);
      s.mover('car', -1, 11, -10);
    },
  },
  {
    id: 'x-duck-jump-switch',
    title: 'Duck · jump · switch',
    beats: 14,
    expert: true,
    build: (s) => {
      for (const l of all) s.ob('billboard', l, 2);
      for (const l of all) s.ob('bins', l, 3.5);
      s.mover('car', -1, 5, -9);
      s.mover('car', 0, 5, -9);
      s.mover('drone', 1, 6.5, -8);
      s.mover('cart', 1, 8, -7);
      s.mover('car', 1, 10, -9);
      s.mover('car', 0, 10, -9);
      s.coins(-1, 9, 4);
    },
  },
  {
    id: 'x-convoy-hop',
    title: 'Convoy hop',
    beats: 22,
    expert: true,
    build: (s) => {
      // Two truck convoys with their gaps out of step: jump the gaps, or switch convoys
      // mid-air. The middle lane is all oncoming traffic.
      s.chain(-1, 1, ['rampHi']);
      const b = 1 + 10 / 6;
      s.convoy(-1, b, ['truck', 3.4, 'truck', 0.3, 'truck', 3.4, 'truck', 0.3, 'truck'], 5, [{ kind: 'ac', at: 12 }]);
      s.convoy(1, b + 0.5, ['truck', 0.3, 'truck', 3.4, 'truck', 0.3, 'truck', 3.4, 'truck'], 5, [{ kind: 'ac', at: 20 }]);
      for (let i = 0; i < 6; i++) s.mover('car', 0, b + 2 + i * 2, -10);
      s.ob('gantry', -1, b + 8, { y: 2.9 });
      s.ob('gantry', 1, b + 12, { y: 2.9 });
      s.special(1, b + 14, 3.6);
    },
  },
  {
    id: 'x-grabber-gauntlet',
    title: 'Grabber gauntlet',
    beats: 18,
    expert: true,
    build: (s) => {
      s.mover('grabber', 0, 2, -5);
      s.mover('car', -1, 3, -10);
      s.mover('car', 1, 3.5, -10);
      s.ob('grabstack', 0, 5.5);
      s.mover('grabber', -1, 7, -5);
      s.mover('grabber', 1, 7.5, -5);
      s.mover('beam', 0, 9.5, -6);
      s.mover('car', -1, 11, -10);
      s.ob('grabstack', 1, 12);
      s.mover('grabber', 0, 13, -5);
      s.mover('car', 0, 15.5, -10);
      s.mover('car', 1, 15.5, -10);
      s.coins(-1, 14, 4);
    },
  },
  {
    id: 'x-zigzag',
    title: 'Zig-zag',
    beats: 16,
    expert: true,
    build: (s) => {
      // A hurdle every beat, alternating lanes, with drones over the lane you'd dodge to.
      const lanes: Lane[] = [0, 1, -1, 0, 1, -1, 0, 1, -1, 0];
      lanes.forEach((l, i) => {
        s.mover('rollbin', l, 2 + i, -5);
        if (i % 2) s.mover('drone', ((l + 2) % 3) - 1 as Lane, 2 + i, -6);
      });
      s.coins(0, 1, 18, { step: 0.75 });
    },
  },
  {
    id: 'x-roofline',
    title: 'Roofline, no brakes',
    beats: 18,
    expert: true,
    build: (s) => {
      // Stairs up, carports with short gaps, gantries and a saucer sweeping the roofs.
      s.chain(0, 1, ['stairs', 'carport', 2.2, 'carport', 2.2, 'carport', 2.2, 'carport']);
      s.ob('gantry', 0, 4, { y: 2.9 });
      s.ob('gantry', 0, 7.5, { y: 2.9 });
      s.mover('beam', 0, 9.5, -5);
      s.mover('car', -1, 5, -10);
      s.mover('car', 1, 6, -10);
      s.mover('car', -1, 9, -10);
      s.special(0, 8.5, 3.5);
    },
  },
];

// ---------------------------------------------------------------- expert, indoors

export const EXPERT_IN: Section[] = [
  {
    id: 'x-rc-weave',
    title: 'RC weave',
    beats: 14,
    expert: true,
    build: (s) => {
      const closed: Lane[][] = [[0, 1], [-1, 0], [0, 1], [-1, 0], [0, 1]];
      closed.forEach((lanes, i) => lanes.forEach((l) => s.mover('rccar', l, 2 + i * 1.5, -11)));
      [-1, 1, -1, 1, -1].forEach((l, i) => s.coins(l as Lane, 1.6 + i * 1.5, 2, { step: 0.3 }));
    },
  },
  {
    id: 'x-train-switch',
    title: 'Train switch',
    beats: 20,
    expert: true,
    build: (s) => {
      s.convoy(-1, 2, ['traincar', 3, 'traincar', 0.4, 'traincar', 3, 'traincar', 0.4, 'engine'], 4.5);
      s.convoy(1, 2.6, ['traincar', 0.4, 'traincar', 3, 'traincar', 0.4, 'traincar', 3, 'engine'], 4.5);
      for (let i = 0; i < 5; i++) s.mover('rccar', 0, 4 + i * 2.5, -11);
    },
  },
  {
    id: 'x-kitchen-gauntlet',
    title: 'Countertop chaos',
    beats: 16,
    expert: true,
    build: (s) => {
      for (const l of all) s.ob('popup', l, 2);
      for (const l of all) s.ob('cable', l, 3.5);
      s.mover('orange', 0, 5, -7);
      s.mover('orange', 1, 5, -7);
      s.mover('scout', -1, 7, -9);
      s.ob('popup', -1, 9);
      s.ob('popup', 0, 9);
      s.mover('toycar', 1, 10.5, -10);
      s.mover('orange', -1, 12, -8);
      s.mover('orange', 0, 12.5, -8);
      s.coins(1, 11, 4);
    },
  },
];
