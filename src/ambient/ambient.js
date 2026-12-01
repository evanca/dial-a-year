import { createFlicker, LAMP_FLICKER, CANDLE_FLICKER, CRT_FLICKER } from './flicker.js';

// The idle room's motion state: one idle clock and what it drives.
// Pure and deterministic: the caller passes the frame loop's time, so a
// hidden tab (whose loop time stops) pauses it too.
//
//   mode()  'standard' (also Gentle: it asks nothing of idle motion)
//           or 'reduced': one still frame. The clock stops where it is and
//           every flicker sits at exactly 1, so nothing moves or blinks.
//
// update(now) returns { time, still, lamp, candle, crt, staticFrame }:
//   time         idle seconds, for the rain, dust and lava shaders
//   lamp, candle, crt   emissive multipliers (≈ 1, ≤ 3 Hz)
//   staticFrame  which CRT static frame to show (0 … staticFrames - 1)

// A frame gap longer than this (a long pause between frames) moves the
// clock only this far, so motion never lurches.
export const MAX_STEP_MS = 100;
// New CRT static patterns per second. The pattern moves; the screen's mean
// brightness does not (each frame is the same noise), so this is not a
// flicker. Its brightness flicker is CRT_FLICKER, under 3 Hz.
export const STATIC_HZ = 10;

export function createAmbient({ mode = () => 'standard', staticFrames = 1 } = {}) {
  const flicker = {
    lamp: createFlicker(LAMP_FLICKER),
    candle: createFlicker(CANDLE_FLICKER),
    crt: createFlicker(CRT_FLICKER),
  };
  let time = 0;
  let last = null;
  let frame = 0;

  return {
    get time() {
      return time;
    },
    update(now) {
      const still = mode() === 'reduced';
      if (!still && last !== null) time += Math.min(Math.max(0, now - last), MAX_STEP_MS) / 1000;
      last = now;
      if (!still) frame = staticFrameAt(time, staticFrames);
      return {
        time,
        still,
        lamp: still ? 1 : flicker.lamp.sample(time),
        candle: still ? 1 : flicker.candle.sample(time),
        crt: still ? 1 : flicker.crt.sample(time),
        staticFrame: frame,
      };
    },
  };
}

// A pseudo-random static frame for each 1/STATIC_HZ step of idle time.
export function staticFrameAt(seconds, count) {
  if (count <= 1) return 0;
  const step = Math.floor(seconds * STATIC_HZ);
  const h = Math.sin(step * 12.9898 + 78.233) * 43758.5453;
  return Math.floor((h - Math.floor(h)) * count) % count;
}
