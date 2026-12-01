// S04 and S05 copy.
// Keyed by dialogue-bible ID.
export { holdFor } from '../dare/copy.js';

export const COPY = Object.freeze({
  OP_VALID_01: 'YOU FOOL. THERE MIGHT BE NO WAY BACK.',
  TXT_OUT_01: 'OUTGOING TRANSMISSION',
  TXT_OUT_02: 'Are you certain?',
  TXT_OUT_03: 'Once you make this call, the past may remember your voice.',
  BTN_OUT_01: 'Call the Number',
  BTN_OUT_02: "No, I'm scared.",
  OP_ABORT_01: 'WISE CHOICE. BUT THE PAST KNOWS YOU TRIED.',
  TXT_CONNECT_01: 'CONNECTING... DO NOT HANG UP.',
  TXT_CALL_01: 'UNKNOWN CALLER · LINE CONNECTED',
  OP_CALL_01: 'Who is this? Only the chosen one can call the past.',
  OP_REPEAT_01: 'YOU AGAIN? I WARNED YOU ABOUT THE PAST.',
  BTN_CALL_01: 'I am the chosen one!',
  BTN_CALL_02: 'Sorry, wrong number.',
  OP_WRONG_01: 'THERE ARE NO WRONG NUMBERS HERE. ONLY WRONG DECISIONS.',
  TXT_WRONG_01: 'The caller hangs up. You return to the desk.',
  BTN_WRONG_01: 'Try calling again',
  OP_CHOSEN_01: 'THE CHOSEN ONE? WE SHALL SEE...',
  OP_CHOSEN_02: 'HOLD THE LINE. YOUR YEAR IS WAITING.',
  OP_CHOSEN_03: 'AND REMEMBER... DO NOT TRUST EVERYTHING YOU SEE.',
  WHISPER_01: "Don't listen to him...",
  BTN_SKIP_01: 'Skip',
  CAP_RING_02: '[The line rings.]',
  CAP_CHUCKLE_01: '[The Operator chuckles.]',
});

// Printed on the call cards, decoration only (aria-hidden): not story copy.
// The exchange is the one on the dial's centre card and the S02 ticket.
export const DECOR = Object.freeze({
  form: 'Trunk call',
  exchange: 'Exchange PAST 4',
  stamp: 'Disconnected',
});
