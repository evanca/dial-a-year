// S09 strings,
// by dialogue-bible ID. Tests check each one against the spec, character for
// character.
export const COPY = Object.freeze({
  TXT_EXIT_01: 'Leaving so soon?',
  TXT_EXIT_02: "The past doesn't like to be forgotten. Are you certain you want to go?",
  BTN_EXIT_01: (year) => `Stay in ${year}`,
  BTN_EXIT_01_LEAD: 'Stay in',
  BTN_EXIT_02: 'Dial Another Year',
  BTN_EXIT_03: 'Leave the Room',
  BTN_EXIT_04: 'Keep Dialing',
  BTN_GLOBAL_05: 'Exit',
  OP_STAY_01: 'THE PAST WELCOMES YOUR CURIOSITY.',
  OP_REDIAL_01: 'ANOTHER YEAR? HOW GREEDY OF YOU.',
  OP_LEAVE_01: 'YOU MAY LEAVE. BUT THE PAST KNOWS YOUR NUMBER.',
  CAP_RING_01: '[A single soft ring]',
  // The stand-in for the S01 title card after Leave.
  TXT_ENTRY_02: 'DIAL A YEAR',
  BTN_ENTRY_01: 'Enter the Room',
});

// Printed on the message slip. It carries no information and is aria-hidden.
export const DECOR = Object.freeze({ slip: 'While you were out' });
