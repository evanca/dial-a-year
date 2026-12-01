// The `DON'T DO IT.` note tearing free and falling onto the desk, as a pose
// for each moment of the fall (progress p, 0 pinned … 1 lying on the desk).
//
// Paper does not drop like a stone: it tears at one corner, peels away from
// the wall, sways side to side while it sinks, turns flat as it slows, and
// lands softly a little way in front of the wall. The path is shaped so the
// sheet (1.15 × 0.86, curled up to 0.12 at its lower corners) never passes
// through the wall or the desk; tests/reactions checks every frame.

const TAU = Math.PI * 2;

export const NOTE_START = { x: 1.75, y: 4.85, z: -3.31, rx: 0, ry: 0, rz: 0.07 };
export const NOTE_END = { x: 1.9, y: 0.004, z: -1.85, rx: -Math.PI / 2, ry: 0, rz: 0.42 };

const TEAR = 0.12; // share of the time spent tearing free

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (v) => v * v * (3 - 2 * v);
const lerp = (a, b, k) => a + (b - a) * k;

export function notePose(p) {
  const t = clamp01(p);
  if (t < TEAR) {
    // Tearing: the free corner swings out and the note sags a little.
    const k = smooth(t / TEAR);
    return { ...NOTE_START, y: NOTE_START.y - 0.05 * k, rz: lerp(NOTE_START.rz, -0.16, k), z: NOTE_START.z + 0.03 * k };
  }
  const s = (t - TEAR) / (1 - TEAR);
  const fade = 1 - s; // sway dies out as it settles
  const sink = 0.5 - Math.cos(Math.PI * s) / 2; // gentle start, glide, soft landing
  const startY = NOTE_START.y - 0.05;
  return {
    x: lerp(NOTE_START.x, NOTE_END.x, s) + Math.sin(TAU * 1.1 * s) * 0.22 * fade,
    y: lerp(startY, NOTE_END.y, sink),
    z: lerp(NOTE_START.z + 0.03, NOTE_END.z, smooth(clamp01(s / 0.55))),
    rx: NOTE_END.rx * smooth(clamp01((s - 0.2) / 0.6)),
    ry: Math.sin(TAU * 0.8 * s) * 0.3 * fade,
    // The sway starts from zero so the hand-off from the tear does not snap.
    rz: lerp(-0.16, NOTE_END.rz, s) + (Math.sin(TAU * 1.1 * s + 0.6) - Math.sin(0.6)) * 0.18 * fade,
  };
}
