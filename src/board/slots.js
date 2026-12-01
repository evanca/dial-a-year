// The board's seven pins, in reading and focus order
// . Each slot's size and tilt live in layout.css under its class, and
// its place on the wide board comes from seats.js (by how many pins are
// up); here are only what the DOM needs: the class, the instant skin's
// pushpin and Dymo tape colours, and the dust delay (fixed per slot).
export const SLOTS = [
  { topic: 'music', slot: 'music', tack: null, tape: null, dust: 0 },
  { topic: 'news', slot: 'news', tack: 'cream', tape: 'blue', dust: 140 },
  { topic: 'movies', slot: 'movies', tack: 'blue', tape: 'violet', dust: 60 },
  { topic: 'events', slot: 'events', tack: 'red', tape: null, dust: 200 },
  { topic: 'prices', slot: 'prices', tack: 'cream', tape: null, dust: 90 },
  { topic: 'people', slot: 'people', tack: 'violet', tape: 'violet', dust: 240 },
  { topic: 'mystery', slot: 'mystery', tack: 'red', tape: 'blue', dust: 30 },
];

// Papers that are not pins: the year card and the envelope.
export const DUST_DELAY = { year: 0, share: 180 };
