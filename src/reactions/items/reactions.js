import { keys, shake } from '../../motion/tracks.js';

// What each room item does when clicked, tapped or chosen from the keyboard
// list, as reactions for the shared player (src/motion/reaction-player.js)
// on the channels in channels.js. Each lasts 1–3 s.
//
// Variants: `reduced` (reduced motion) is a light change only: nothing
// moves and nothing flickers. Items whose full reaction flickers (the
// jack-o'-lantern, the lamp, the TV) play the same calm variant in Gentle
// intensity (`gentle`). Every cue fires at 0, as the reaction starts.
//
// Brightness: only the jack-o'-lantern's and the TV's glow and the fogged
// handprint rise above rest; brightness.js bounds them, and tests hold every
// frame of every variant, and all nine at once, under the 10% limit of
// Flickers stay at 3 or fewer per second.

const DEG = Math.PI / 180;

// A dim and return, for the calm variants: down over `fall`, held, back.
const dip = (to, { fall = 700, hold = 1000, rise = 800 } = {}) =>
  keys([[0, 1], [fall, to, 'inOut'], [fall + hold, to], [fall + hold + rise, 1, 'inOut']]);

// The jack-o'-lantern: its face sputters (two flickers), flares and grins
// wider, then goes dark and slowly relights. It is one of the room's
// brightest lights, so the flare stays small: the wider grin already shows
// more of the candle (brightness.js).
const pumpkinCalm = {
  cues: [{ at: 0, id: 'sfx/pumpkin_candle_flare' }],
  tracks: { pumpkinGlow: dip(0.15, { fall: 700, hold: 900, rise: 800 }) },
};
const pumpkin = {
  id: 'pumpkin',
  cues: pumpkinCalm.cues,
  tracks: {
    pumpkinGlow: keys([
      [0, 1], [110, 0.3, 'out'], [220, 1.2, 'out'], [360, 0.35, 'out'], [520, 1.3, 'out'],
      [640, 1.1], [1500, 1.1], [1800, 0.05, 'in'], [2100, 0.05], [2700, 1, 'inOut'],
    ]),
    pumpkinGrin: keys([[0, 0], [600, 0], [640, 1], [1700, 1], [1740, 0]]),
  },
  reduced: pumpkinCalm,
  gentle: pumpkinCalm,
};

// The lava lamp: the wax stops dead, then sinks to the bottom of the glass,
// against the heat; the glow sags with it and the wax drifts back up.
const lava = {
  id: 'lava',
  cues: [{ at: 0, id: 'sfx/lava_wax_sink' }],
  tracks: {
    lavaFreeze: keys([[0, 0], [1, 1], [2900, 1], [2900, 0]]),
    lavaSink: keys([[0, 0], [500, 0], [1900, 1, 'inOut'], [2300, 1], [2900, 0, 'inOut']]),
    lavaGlow: keys([[0, 1], [500, 1], [1600, 0.7, 'inOut'], [2300, 0.7], [2900, 1, 'inOut']]),
  },
  reduced: {
    cues: [{ at: 0, id: 'sfx/lava_wax_sink' }],
    tracks: { lavaGlow: dip(0.45, { fall: 700, hold: 1000, rise: 900 }) },
  },
};

// The TV: one surge of static (a single rise, held, then down), and in it
// the TV haunt's creature for a blink, its hand on the glass.
const tvCalm = {
  cues: [{ at: 0, id: 'sfx/crt_static_swell' }],
  tracks: {
    tvGlow: dip(0.55, { fall: 600, hold: 600, rise: 600 }),
    tvShape: keys([[0, 0], [600, 0.6, 'inOut'], [1200, 0.6], [1800, 0, 'inOut']]),
  },
};
const tv = {
  id: 'tv',
  cues: tvCalm.cues,
  tracks: {
    tvGlow: keys([[0, 1], [150, 2.2, 'out'], [800, 1.8], [1400, 1, 'inOut']]),
    // Over 1, the static around the creature glows a little more than in
    // the haunt (which stops at 1).
    tvShape: keys([[0, 0], [450, 0], [500, 1.15, 'out'], [730, 1.15], [800, 0, 'in']]),
  },
  reduced: tvCalm,
  gentle: tvCalm,
};

// The lamp: it sputters twice, sags to half, and its light sinks back and
// low, so every shadow on the desk stretches toward the player, while the
// room's fill darkens around them.
const lampCalm = {
  cues: [{ at: 0, id: 'sfx/lamp_low_flicker' }],
  tracks: {
    lampLevel: dip(0.5, { fall: 700, hold: 1100, rise: 800 }),
    roomShade: dip(0.7, { fall: 700, hold: 1100, rise: 800 }),
  },
};
const lamp = {
  id: 'lamp',
  cues: lampCalm.cues,
  tracks: {
    lampLevel: keys([
      [0, 1], [100, 0.35, 'out'], [200, 0.9, 'out'], [340, 0.25, 'out'], [480, 0.8, 'out'],
      [700, 0.5, 'inOut'], [1900, 0.5], [2600, 1, 'inOut'],
    ]),
    lampLean: keys([[0, 0], [400, 0], [1300, 1, 'inOut'], [1900, 1], [2600, 0, 'inOut']]),
    roomShade: keys([[0, 1], [400, 1], [1300, 0.6, 'inOut'], [1900, 0.6], [2600, 1, 'inOut']]),
  },
  reduced: lampCalm,
  gentle: lampCalm,
};

// The window: something brushes the right curtain from behind, then a small
// handprint fogs the inside of the glass and fades (the handprint haunt).
const window_ = {
  id: 'window',
  cues: [{ at: 0, id: 'sfx/curtain_rustle' }],
  tracks: {
    curtainTwitch: shake({ amplitude: 1, frequency: 2.5, cycles: 2.5, decay: 2 }),
    handprint: keys([[0, 0], [500, 0], [1300, 0.85, 'inOut'], [1800, 0.85], [2900, 0, 'inOut']]),
  },
  reduced: {
    cues: [{ at: 0, id: 'sfx/curtain_rustle' }],
    tracks: { handprint: keys([[0, 0], [1000, 0.8, 'inOut'], [1700, 0.8], [2900, 0, 'inOut']]) },
  },
};

// The note: it shivers on its pin, and its red ink runs down the paper and
// draws back.
const note = {
  id: 'note',
  cues: [{ at: 0, id: 'sfx/note_pin_creak' }],
  tracks: {
    noteShiver: shake({ amplitude: 2.5 * DEG, frequency: 11, cycles: 7, decay: 2.5 }),
    noteBleed: keys([[0, 0], [250, 0], [1100, 1, 'out'], [1500, 1], [2200, 0, 'inOut']]),
  },
  reduced: {
    cues: [{ at: 0, id: 'sfx/note_pin_creak' }],
    tracks: { noteBleed: keys([[0, 0], [800, 0.8, 'inOut'], [1400, 0.8], [2200, 0, 'inOut']]) },
  },
};

// The books: one creeps out of the shelf, waits, and snaps back.
const books = {
  id: 'books',
  cues: [{ at: 0, id: 'sfx/book_slide' }],
  tracks: { bookSlide: keys([[0, 0], [900, 1, 'inOut'], [1400, 1], [1750, 0, 'in']]) },
  reduced: {
    cues: [{ at: 0, id: 'sfx/book_slide' }],
    tracks: { shelfGlow: dip(0.3, { fall: 600, hold: 700, rise: 700 }) },
  },
};

// The shelf ghost already faces the room, so its look is the beat: it turns
// slowly away toward the window, holds, then snaps its head back to the
// player.
const ghost = {
  id: 'ghost',
  cues: [{ at: 0, id: 'amb/old_house_wood_creaks' }],
  tracks: { ghostTurn: keys([[0, 0], [900, 1, 'inOut'], [1500, 1], [1680, 0, 'out']]) },
  reduced: {
    cues: [{ at: 0, id: 'amb/old_house_wood_creaks' }],
    tracks: { ghostShade: dip(0.35, { fall: 700, hold: 1000, rise: 800 }) },
  },
};

// The candy bowl: the sweets jostle, and one climbs the rim, drops to the
// desk and rolls away. It stays where it stops.
const candy = {
  id: 'candy',
  cues: [{ at: 0, id: 'sfx/candy_rattle' }],
  tracks: {
    candyRattle: shake({ amplitude: 1, frequency: 14, cycles: 7, decay: 2 }),
    candyRoll: keys([[0, 0], [300, 0], [1700, 1], [1700, 0]]),
  },
  reduced: {
    cues: [{ at: 0, id: 'sfx/candy_rattle' }],
    tracks: { candyShade: dip(0.4, { fall: 600, hold: 600, rise: 700 }) },
  },
};

export const ITEM_REACTIONS = Object.freeze({ pumpkin, lava, tv, lamp, window: window_, note, books, ghost, candy });

// Every variant of a reaction: [name, { tracks, cues }].
export function variantsOf(reaction) {
  const list = [['standard', reaction]];
  if (reaction.reduced) list.push(['reduced', reaction.reduced]);
  if (reaction.gentle) list.push(['gentle', reaction.gentle]);
  return list;
}

// How long a variant runs: its longest track.
export const variantDuration = (variant) => Math.max(...Object.values(variant.tracks).map((track) => track.duration));
