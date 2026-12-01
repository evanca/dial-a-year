// S09 beats as cue sequences. Pure data, so
// the order and timings are unit-tested. Times are ms from the choice.
// Reduced motion changes how things move (the fade), never when lines and
// sounds fire.
import { COPY } from './copy.js';
import { REACTION_MS } from '../dial/session.js';

export const MOTION = Object.freeze({
  full: { fade: 800, lightsNow: 300 },
  reduced: { fade: 400, lightsNow: 300 },
});
export const motionFor = (reduced) => (reduced ? MOTION.reduced : MOTION.full);

// Lights-out: 5 lights, 450 ms apart, each about 230 ms (src/reactions/phone.js).
export const LIGHTS_AT = 900;
export const RING_AT = 3200;
export const FADE_AT = 4000;
export const RING_MS = 1600;

// A spoken line: its text is the cue's caption, held `hold` ms.
const spoken = (id, at, hold) => ({ at, id, essential: true, data: { caption: COPY[id], duration: hold } });

export const STAY_CUES = Object.freeze([spoken('OP_STAY_01', 160, REACTION_MS)]);

export const REDIAL_CUES = Object.freeze([
  spoken('OP_REDIAL_01', 0, REACTION_MS),
  { at: 200, id: 'EXIT_DUST' },
  { at: 900, id: 'EXIT_REDIAL', essential: true },
  { at: 2700, id: 'EXIT_DIAL_READY', essential: true },
]);

export function leaveCues(reduced) {
  const { fade } = motionFor(reduced);
  return [
    { at: 0, id: 'EXIT_ARM_SKIP', essential: true },
    spoken('OP_LEAVE_01', 0, 3000),
    { at: 400, id: 'SFX_HANGUP_01' },
    { at: 700, id: 'SFX_DISCONNECT_01' },
    { at: LIGHTS_AT, id: 'EXIT_LIGHTS', essential: true },
    { at: RING_AT, id: 'SFX_RING_FINAL_01', data: { caption: COPY.CAP_RING_01, duration: RING_MS, soundOnly: true } },
    { at: FADE_AT, id: 'EXIT_FADE', essential: true, data: { duration: fade } },
    { at: FADE_AT + fade, id: 'EXIT_LEAVE', essential: true },
  ];
}

// Any input during Leave: the lights still on go out together, then the fade.
export function skipCues(reduced) {
  const { fade, lightsNow } = motionFor(reduced);
  return [
    { at: 0, id: 'EXIT_LIGHTS_NOW', essential: true, data: { duration: lightsNow } },
    { at: lightsNow, id: 'EXIT_FADE', essential: true, data: { duration: fade } },
    { at: lightsNow + fade, id: 'EXIT_LEAVE', essential: true },
  ];
}
