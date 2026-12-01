// The S06 timeline. Pure: every picture value
// is a function of the scene clock `t` in ms, so a frozen frame (?t=) is the
// same frame the live run shows at that moment, and a slow device skips
// ahead instead of stretching the tunnel.

import { VOICE_TEXT, WHISPER_TAKES } from '../audio/voice-cues.js';

export const FULL = Object.freeze({
  stretch: [0, 700],
  fold: [450, 1650], // four corners, staggered
  recede: [1450, 2300],
  iris: [1850, 3000],
  year: [2500, 4100],
  cruise: [2300, 9400],
  collapse: [9400, 10700],
  click: 10700,
  black: [10700, 11400],
  done: 11400,
});

// Reduced motion: no vortex, no fold, no travel, no collapse. The room plate
// cross-fades to the still year card (fallback.js); two later cross-fades
// swap its pinned papers; the same click and black beat end it. Same clock,
// same lines.
export const REDUCED = Object.freeze({
  dissolve: [0, 1200],
  swapA: [4200, 5400],
  swapB: [7000, 8200],
  click: 10700,
  black: [10700, 11400],
  done: 11400,
});

export const FOLD_STAGGER = 120;
export const FOLD_EACH = 840;
export const SKIP_BLACK = 500;

// The tunnel waits for data: where the collapse would start, a year
// whose topics are still loading holds the clock until they settle, never
// longer than HOLD_MAX. Both modes hold at the same point of the same clock.
export const HOLD_AT = FULL.collapse[0];
export const HOLD_MAX = 6000;

// The tunnel's whisper places: each has its time and length, and shows a
// line of the one whisper pool as text (no voice since 2026-11-23). A
// later call shows only some places; player.js picks them and their lines.
export const TUNNEL_WHISPERS = Object.freeze(['WHISPER_02', 'WHISPER_03', 'WHISPER_04']);
// Without a pick (a frozen review frame): the takes a first call hears
// after S05 took the first.
const DEFAULT_WHISPERS = TUNNEL_WHISPERS.map((id, i) => ({ id, take: { id: WHISPER_TAKES[i + 1], text: VOICE_TEXT[WHISPER_TAKES[i + 1]] } }));

// Cues, by copy ID. `essential` cues still fire on Skip Travel.
// `whispers` are { id, take }: the places to play and what each says.
export function tunnelCues({ reduced = false, whispers = DEFAULT_WHISPERS } = {}) {
  const s = reduced ? REDUCED : FULL;
  const cues = [
    { at: 0, id: 'TUNNEL_START', essential: true },
    { at: 0, id: 'AMB_RAIN_OUT' },
    { at: 3000, id: 'WHISPER_02', data: { duration: 2100 } },
    { at: 5100, id: 'WHISPER_03', data: { duration: 2100 } },
    { at: 7200, id: 'WHISPER_04', data: { duration: 3500 } },
    { at: s.click, id: 'TUNNEL_CLICK', essential: true },
    { at: s.done, id: 'DONE', essential: true },
  ];
  if (!reduced) {
    cues.push(
      { at: 300, id: 'ROOM_STRETCH_CREAK' },
      { at: 1900, id: 'VORTEX_SUCTION_RISE' },
      { at: 2300, id: 'TUNNEL_MUSIC' },
      { at: FULL.collapse[0], id: 'TUNNEL_FINAL_COLLAPSE' },
    );
  }
  const said = new Map(whispers.map(({ id, take }) => [id, take]));
  return cues
    .filter((c) => !TUNNEL_WHISPERS.includes(c.id) || said.has(c.id))
    .map((c) => (said.has(c.id) ? { ...c, data: { ...c.data, caption: said.get(c.id).text, line: said.get(c.id).id } } : c))
    .sort((a, b) => a.at - b.at);
}

export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const span = ([a, b], t) => clamp01((t - a) / (b - a));
const smooth = (x) => x * x * (3 - 2 * x);
const smoother = (x) => x * x * x * (x * (x * 6 - 15) + 10);
const easeIn = (x) => x * x * x;

// World units per second the camera travels at `t`.
const CRUISE = 4.2;
const RUSH = 15;
export function speedAt(t) {
  const start = span([FULL.recede[0], FULL.cruise[0] + 900], t);
  const rush = span(FULL.collapse, t);
  return CRUISE * (0.35 + 0.65 * smooth(start)) * (t < FULL.recede[0] ? 0 : 1) + (RUSH - CRUISE) * easeIn(rush);
}

// Distance travelled by `t` (ms): the integral of speedAt, in 20 ms steps,
// so it never jumps and every frozen frame agrees with the live run.
export function travelAt(t) {
  const end = Math.min(t, FULL.click);
  let d = 0;
  for (let x = 0; x < end; x += 20) d += speedAt(x) * (Math.min(20, end - x) / 1000);
  return d;
}

// Every value the picture needs at scene time `t`, full motion. `held` is
// how long the tunnel has held for data (hold.js): the clock stood just
// before the collapse while the vortex went on cruising, so travel, spin
// and drift carry that time at cruise speed and the picture never jumps.
export function frameAt(t, held = 0) {
  const fold = [0, 1, 2, 3].map((i) => smoother(clamp01((t - FULL.fold[0] - i * FOLD_STAGGER) / FOLD_EACH)));
  const collapse = smoother(span(FULL.collapse, t));
  return {
    t: t + held,
    stretch: smooth(span(FULL.stretch, t)),
    fold,
    recede: smoother(span(FULL.recede, t)),
    plate: t < FULL.recede[1],
    iris: smoother(span(FULL.iris, t)),
    year: smooth(span(FULL.year, t)),
    travel: travelAt(t) + CRUISE * held / 1000,
    spin: 0.1 * (Math.max(0, t - FULL.recede[0]) + held) / 1000,
    collapse,
    fovBreath: 4 * collapse,
    black: t >= FULL.black[0] ? 1 : 0,
    fragments: smooth(span([FULL.recede[0], FULL.iris[1]], t)),
  };
}

// Reduced motion: still layers that change only by opacity.
export function reducedFrameAt(t) {
  return {
    t,
    dissolve: smoother(span(REDUCED.dissolve, t)),
    swap: t < REDUCED.swapA[0] ? 0 : t < REDUCED.swapB[0] ? 1 : 2,
    swapMix: t < REDUCED.swapB[0] ? smooth(span(REDUCED.swapA, t)) : smooth(span(REDUCED.swapB, t)),
    black: t >= REDUCED.black[0] ? 1 : 0,
  };
}

// How much of still paper `i` shows at reduced frame `r`: set 0 first, then
// each swap cross-fades to the next set. Opacity only; nothing moves.
export function stillPaperAlpha(r, i) {
  const set = i % 3;
  if (r.swap === 0) return set === 0 ? 1 : 0;
  if (set === r.swap) return r.swapMix;
  if (set === r.swap - 1) return 1 - r.swapMix;
  return 0;
}
