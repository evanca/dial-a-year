// S02 copy.
// Keyed by the dialogue-bible IDs.
export const COPY = Object.freeze({
  TXT_AIR_01: 'Will',
  TXT_AIR_02: 'You',
  TXT_AIR_03: 'Dare',
  TXT_AIR_04: 'To',
  TXT_AIR_05: 'Call',
  TXT_AIR_06: 'The',
  TXT_AIR_07: 'Past?',
  TXT_DARE_01: 'Will you dare to call the past?',
  TXT_DARE_02: 'Some things are better left forgotten. You still have a chance to walk away.',
  BTN_DARE_01: 'Yes, I dare.',
  BTN_DARE_02: "No, I'm scared.",
  AIR_COWARD_01: 'YOU. COWARD!',
  CAP_LAUGH_01: '[A cold laugh crackles down the line]',
  TXT_COWARD_02: 'The darkness laughs at you.',
  BTN_COWARD_01: "Fine! I'll do it.",
  BTN_COWARD_02: 'Leave the Room',
  OP_DIAL_01: 'DIAL A YEAR OF THE PAST, IF YOU DARE.',
  // The title card's title and buttons, for the stand-in shown after Leave the Room.
  TXT_ENTRY_02: 'DIAL A YEAR',
  BTN_ENTRY_01: 'Enter the Room',
  BTN_ENTRY_02: 'Continue Muted',
});

// The seven floating words as one air line, in order.
export const WORDS = [1, 2, 3, 4, 5, 6, 7].map((n) => COPY[`TXT_AIR_0${n}`]).join(' ');

// Printed on the ticket, decoration only (aria-hidden): not story copy.
// The exchange is the one on the dial's centre card.
export const DECOR = Object.freeze({
  head: 'Trunk call',
  exchange: 'Exchange PAST 4',
  stamp: 'Refused',
});

// How long a spoken line's caption holds (the call spec's hold rule).
export const holdFor = (text) => Math.max(2600, 60 * text.length + 800);
