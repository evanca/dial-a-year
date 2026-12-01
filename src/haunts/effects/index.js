import { tvSilhouette } from './tv-silhouette.js';
import { shelfGhost } from './shelf-ghost.js';
import { handprint } from './handprint.js';
import { lavaFace } from './lava-face.js';
import { polaroid } from './polaroid.js';
import { crawlingHand } from './crawling-hand.js';
import { cordTwitch } from './cord-twitch.js';
import { eyes } from './eyes.js';
import { pumpkinFlame } from './pumpkin-flame.js';

// Every haunting detail the scheduler may play. An effect is data:
//
//   id        its name (also the ?haunt= value)
//   trigger   'idle' (8 s with no input), or a signal the scene sends:
//             'dialog-close'
//   states    the experience states it may start in
//   tiers     the quality tiers it runs on
//   lasting   true when its end pose stays (an interrupt holds it there)
//   plan(settings)       the variant for { gentle, reduced }, or null when
//                        those settings skip it: { duration, peak, cues,
//                        states? } plus what pose() needs
//   pose(t, plan, level) the numbers the scene shows `t` ms in; `level`
//                        falls from 1 to 0 while an interrupt fades it out
export const EFFECTS = Object.freeze([tvSilhouette, shelfGhost, handprint, lavaFace, polaroid, crawlingHand, cordTwitch, eyes, pumpkinFlame]);

export const effectById = (id) => EFFECTS.find((effect) => effect.id === id) ?? null;
