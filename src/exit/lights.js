// Skipping the Leave sequence: the lights still on go out
// together from wherever they are, so nothing jumps. Same lights as the
// lights-out reaction (src/reactions/phone.js), each to the same end level
// (the window stays at 15%), same move with reduced motion.
import { keys } from '../motion/tracks.js';
import { LIGHTS_OUT } from '../reactions/phone.js';

// Channel → the level lights-out leaves it at.
export const EXIT_LEVELS = Object.freeze(Object.fromEntries(
  LIGHTS_OUT.flatMap(({ channels, to }) => channels.map((name) => [name, to])),
));
export const EXIT_LIGHTS = Object.freeze(Object.keys(EXIT_LEVELS));

export function lightsOutNow(ms) {
  const tracks = () => Object.fromEntries(EXIT_LIGHTS.map((name) => [name, keys([[0, 'current'], [ms, EXIT_LEVELS[name], 'inOut']])]));
  return { id: 'lights-out-now', tracks: tracks(), reduced: { tracks: tracks() } };
}
