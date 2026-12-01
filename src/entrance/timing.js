// S01 timings, cue sequences and light curves.
// Pure data and pure functions, so every beat is unit-tested.
// Times are ms from the title-card button press. Reduced motion changes how
// the picture arrives, never the cue order.
import { EASE } from '../motion/easing.js';

export const TITLE_OUT = { full: 600, reduced: 200 };
export const SKIP_FADE = { full: { in: 240, out: 200 }, reduced: { in: 120, out: 120 } };
// Skip Intro: half of a 400 ms fade-to-black, the cut under it, then back.
export const SKIP_BLACK = 200;
// Every sound ramps to its bed level this fast after a Skip.
export const SKIP_BED_MS = 300;
export const CAMERA = { at: 600, duration: 6500, ease: 'dolly' };

// Sound cues use their file names as IDs; picture beats are S01_*.
// Essential cues still fire when the timeline is finished early.
const sounds = (times) => [
  { at: times.hum, id: 'amb/room_low_electrical_hum' },
  { at: times.rain, id: 'amb/window_rain_distant' },
  { at: times.air, id: 'amb/room_air_and_dust' },
  { at: times.air, id: 'music/entrance_dread' },
  { at: times.lamp, id: 'sfx/lamp_low_flicker' },
  { at: times.creak, id: 'amb/old_house_wood_creaks' },
  { at: times.receiver, id: 'sfx/phone_receiver_settle' },
  { at: times.pin, id: 'sfx/note_pin_creak' },
];

const beats = (times) => [
  { at: times.skip, id: 'S01_SKIP_SHOW', essential: true },
  { at: times.reveal, id: 'S01_REVEAL', essential: true },
  { at: times.words, id: 'S01_WORDS', essential: true },
];

export const FULL_TIMES = Object.freeze({
  hum: 0, rain: 400, skip: 600, air: 600, lamp: 2600, creak: 3400, receiver: 5800, reveal: 7100, pin: 7500, words: 9100,
});
// 600 ms of black, the room fades up over 1200 ms, then the same 2000 ms
// rest. The sound cues keep their order, closer together.
export const REDUCED_TIMES = Object.freeze({
  hum: 0, rain: 400, skip: 600, air: 600, lamp: 1200, creak: 1400, receiver: 1700, reveal: 1800, pin: 2200, words: 3800,
});

export function entranceCues(reduced) {
  const times = reduced ? REDUCED_TIMES : FULL_TIMES;
  const cues = [...sounds(times), ...beats(times)];
  if (!reduced) {
    cues.push({ at: CAMERA.at, id: 'S01_CAMERA' }, { at: times.pin, id: 'S01_NOTE_SWAY' });
  }
  return cues;
}

// 0 → 1 from `start` over `duration`, along `ease`.
function ramp(t, start, duration, ease = 'inOut') {
  if (t <= start) return 0;
  if (t >= start + duration) return 1;
  return EASE[ease]((t - start) / duration);
}

// The hanging lamp's warm-up: 0 → 0.35 (220 ms out) → 0.25 (120 ms) →
// rest (1400 ms inOut). One soft dip, like an old filament; not a loop.
const LAMP_AT = 2600;
function lampLevel(t) {
  const s = t - LAMP_AT;
  if (s <= 0) return 0;
  if (s < 220) return 0.35 * EASE.out(s / 220);
  if (s < 340) return 0.35 - 0.1 * EASE.inOut((s - 220) / 120);
  return 0.25 + 0.75 * ramp(s, 340, 1400);
}

// Light levels at `t`, each 0 (dark) to 1 (rest), and `dark`: the black
// over the whole frame (1 is black). Window first, then the practicals,
// then the lamp. Reduced: black for 600 ms, then all together over 1200 ms.
export function pictureAt(t, reduced) {
  if (reduced) {
    const up = ramp(t, 600, 1200);
    return { dark: 1 - up, window: up, practicals: up, lamp: up };
  }
  return {
    dark: 1 - ramp(t, 400, 3000),
    window: ramp(t, 400, 2400),
    // CRT, lava lamp and pumpkins share one light channel in the room, so
    // they rise together across their three 500 ms-staggered slots.
    practicals: ramp(t, 1400, 1800, 'out'),
    lamp: lampLevel(t),
  };
}

export const AT_REST = Object.freeze({ dark: 0, window: 1, practicals: 1, lamp: 1 });
export const IN_BLACK = Object.freeze({ dark: 1, window: 0, practicals: 0, lamp: 0 });

// When the picture stops changing: the room at rest.
export const pictureEnd = (reduced) => (reduced ? REDUCED_TIMES.reveal : FULL_TIMES.reveal);

// The note's one sway on its pin: 1.2° and back over 900 ms.
export const SWAY = { degrees: 1.2, duration: 900 };
export const swayAt = (s) => (s <= 0 || s >= SWAY.duration ? 0 : SWAY.degrees * Math.sin(Math.PI * EASE.inOut(s / SWAY.duration)));
