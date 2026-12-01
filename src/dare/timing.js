// S02 timings and cue sequences. Pure data,
// so the beats are unit-tested. Reduced motion changes how things move, never
// the cue order or how long a line holds.
import { COPY, holdFor } from './copy.js';

// Buttons ignore activation this long after they appear (the input guard).
export const GUARD_MS = 400;
// C02 opens this long after the words settle, or after a Skip Intro.
export const OPEN_DELAY = { settled: 600, skipped: 300 };

// CSS easings matching src/motion/easing.js.
export const CSS_EASE = Object.freeze({
  out: 'cubic-bezier(0.33, 1, 0.68, 1)',
  in: 'cubic-bezier(0.32, 0, 0.67, 0)',
  inOut: 'cubic-bezier(0.37, 0, 0.63, 1)',
});

export const MOTION = Object.freeze({
  full: {
    open: { duration: 280, rise: 10 },
    textOut: 160,
    choicesIn: 220,
    dissolve: { duration: 700, puffs: 110, drift: 120 },
    wordsOut: 900,
    taunt: { duration: 600, settle: 200, overshoot: 1.02, breathe: 3000 },
    tauntOut: 600,
    back: 300,
    leave: { out: 400, black: 800 },
  },
  reduced: {
    open: { duration: 120, rise: 0 },
    textOut: 160,
    choicesIn: 220,
    dissolve: { duration: 200, puffs: 0, drift: 0 },
    wordsOut: 200,
    taunt: { duration: 300, settle: 0, overshoot: 1, breathe: 0 },
    tauntOut: 300,
    back: 300,
    leave: { out: 150, black: 250 },
  },
});

export const motionFor = (reduced) => (reduced ? MOTION.reduced : MOTION.full);

const spoken = (id, at) => ({ at, id, essential: true, data: { caption: COPY[id], duration: holdFor(COPY[id]) } });

// The seven words: Will You Dare · To Call The · Past?, one
// at a time with a breath between the groups; once `Past?` has settled they
// dim to 90% and C02 opens 600 ms later. `plan` is the words line's
// revealPlan (src/air-text/plan.js). Skip fires only the essential cues.
export const WORDS_GROUPS = Object.freeze([3, 3, 1]);
export const WORDS_HOLD = { opacity: 0.9, duration: 800 };
// The room is still for WORDS_LEAD ms before the first word (S02 trigger).
export const WORDS_LEAD = 1000;
// The tension bed rises once `Past?` settles, a skip included, and
// leaves on Yes as the camera moves, over TENSION_OUT_MS.
export const TENSION_BED = 'amb/near_silent_tension';
export const TENSION_OUT_MS = 1200;
export const wordsCues = (plan) => [
  ...plan.steps.map((s) => ({ at: WORDS_LEAD + s.at, id: `TXT_AIR_0${s.index + 1}`, data: { index: s.index } })),
  { at: WORDS_LEAD + plan.settled, id: 'WORDS_SETTLED', essential: true },
  { at: WORDS_LEAD + plan.settled, id: TENSION_BED, essential: true },
  { at: WORDS_LEAD + plan.settled + OPEN_DELAY.settled, id: 'DARE_OPEN', essential: true },
];

// `Yes, I dare.` and `Fine! I'll do it.`.
export const YES_CUES = Object.freeze([
  { at: 0, id: 'DARE_DISSOLVE', essential: true },
  { at: 0, id: 'horror/smoke_dialog_dissolve' },
  { at: 300, id: 'DARE_CAMERA', essential: true },
  spoken('OP_DIAL_01', 900),
  { at: 2100, id: 'DARE_DIAL_READY', essential: true },
]);

// `No, I'm scared.`. The choices appear at 1200 ms, after the taunt.
// AIR_COWARD_01 has no caption: YOU. COWARD! is already in the air as text,
// so a caption would only say it twice. The live region still announces it.
// The mocking laugh is 1.2 s; CAP_LAUGH_01 shows for exactly that long.
export const LAUGH_MS = 1200;
export const COWARD_CUES = Object.freeze([
  { at: 0, id: 'COWARD_BEGIN', essential: true },
  { at: 300, id: 'AIR_COWARD_01', essential: true },
  { at: 900, id: 'horror/mock_laugh', data: { caption: COPY.CAP_LAUGH_01, duration: LAUGH_MS } },
  { at: 1200, id: 'COWARD_CHOICES', essential: true },
]);
