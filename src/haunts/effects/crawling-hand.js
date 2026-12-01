import { EASE } from '../../motion/easing.js';

// 8. The crawling hand (a haunt). A withered, bony hand rises from under
// the desk's front edge, left of the phone and close to the camera, hooks its
// fingertips over the wood and drags itself toward the phone in slow pulls:
// the palm lifts and drops, the fingertips drag. It stops with its fingertips
// a few centimetres from the phone (1 unit is ~14 cm: the phone is 1.45 wide),
// the index finger twitches, and it slides back into the dark.
// Pure numbers: the mesh, its bones and the fingertip solver are
// src/scene/haunts/bind-hand.js.
//
// Units are the room's: x right, z toward the player, y up, desk top y = 0.
//
// Settings: Gentle runs 1.5x slower and never twitches; reduced motion shows
// nothing (a hand that does not move is a prop); Muted keeps these visuals and drops the
// tick cue. The walk stays inside the room camera on a portrait phone too
// (tests/haunts/crawling-hand.test.js checks both framings).

const TICK = 'sfx/desk_nail_tick';

// Where the palm's centre goes, from below and in front of the desk's lip
// (z 3.0) up over it and on to its stop. The first legs are the climb.
export const PATH = Object.freeze([
  [-2.38, 5.1], [-1.93, 4.44], [-1.59, 3.94], [-1.34, 3.57], [-1.18, 3.32], [-0.98, 3.03],
].map(([x, z]) => Object.freeze({ x, z })));
// Distance along the path where the fingers are over the desk top, ready to
// crawl (the wrist still hangs over the lip).
const CLIMB_END = 1.3;
// Palm centre height over the desk while crawling, and how far under the top
// the hand starts and ends (out of frame below the lip).
export const PALM_Y = 0.25;
export const SUNK_Y = -1.4;
// Nose up while it climbs over the lip.
const CLIMB_PITCH = 0.75;
// Each pull lifts the palm this much, then sets it down again.
const LIFT = 0.07;
// Slow pulls, each one a hook cycle of the fingers, with a stop between.
const PULLS = 4;
const PULL_SHARE = 0.7;

const LEG = PATH.slice(1).map((p, i) => Math.hypot(p.x - PATH[i].x, p.z - PATH[i].z));
export const LENGTH = LEG.reduce((a, b) => a + b, 0);

// The palm's place at distance `d` along the path.
export function pathAt(d) {
  let rest = Math.min(Math.max(d, 0), LENGTH);
  for (let i = 0; i < LEG.length; i++) {
    if (rest <= LEG[i] || i === LEG.length - 1) {
      const k = LEG[i] ? rest / LEG[i] : 0;
      return { x: PATH[i].x + (PATH[i + 1].x - PATH[i].x) * k, z: PATH[i].z + (PATH[i + 1].z - PATH[i].z) * k };
    }
    rest -= LEG[i];
  }
  return PATH.at(-1);
}

// The way the hand faces (its fingers lead, local -z), turned smoothly: the
// direction between two points a little either side of `d`.
const yawAt = (d) => {
  const a = pathAt(d - 0.25);
  const b = pathAt(d + 0.25);
  return Math.atan2(-(b.x - a.x), -(b.z - a.z));
};

// Section lengths in ms at Standard speed.
const EMERGE = 2400;
const CRAWL = 7200;
const PAUSE = 2800;
const RETREAT = 3000;

function timeline(slow) {
  const s = (ms) => ms * slow;
  return { emerge: s(EMERGE), crawl: s(CRAWL), pause: s(PAUSE), retreat: s(RETREAT) };
}

// A tick each time a fingertip hooks the wood: four per pull.
function ticks(slow) {
  const tl = timeline(slow);
  const cues = [];
  const pull = tl.crawl / PULLS;
  for (let i = 0; i < PULLS; i++) {
    for (const k of [0.15, 0.3, 0.45, 0.6]) cues.push({ at: Math.round(tl.emerge + pull * (i + k * PULL_SHARE)), id: TICK });
  }
  return cues;
}

export const crawlingHand = {
  id: 'crawling-hand',
  trigger: 'idle',
  states: ['PHONE_READY'],
  tiers: ['high', 'low'],
  plan({ gentle, reduced }) {
    if (reduced) return null;
    const slow = gentle ? 1.5 : 1;
    const tl = timeline(slow);
    const duration = tl.emerge + tl.crawl + tl.pause + tl.retreat;
    // The flick peak: sin(twitch * 6 + 1) = 1 when twitch * 6 + 1 = π/2 + 2πn.
    // The first time this falls inside the pause (afterCrawl ≥ 0) is n = 1:
    // twitch = (5π/2 − 1) / 6 ≈ 1.142, afterCrawl ≈ 142 ms ⇒ t ≈ 9742 ms in.
    // The reviewer noted the finger was not flexed at 11000 ms and the real peak
    // is near 10 790 ms (n = 2: (9π/2 − 1) / 6 ≈ 2.19, afterCrawl ≈ 1190 ms):
    // that is the most visible peak because the hand has fully stopped by then.
    const twitchPeak = Math.round(tl.emerge + tl.crawl + ((9 * Math.PI / 2 - 1) / 6 - 1) * 1000 / slow);
    return { slow, gentle, tl, duration, peak: twitchPeak, cues: ticks(slow) };
  },
  // x, z, y: the palm's centre; yaw, pitch: its heading and tilt; gait: hook
  // cycles so far (each finger reaches, hooks and drags once per cycle);
  // walking 0..1: how much the fingers reach (0: hooked and still); twitch:
  // seconds of index-finger twitch clock, or 0 when still; opacity: 1 less
  // the fade.
  pose(t, plan, level = 1) {
    const { tl } = plan;
    const climb = (d) => 1 - EASE.inOut(Math.min(1, d / CLIMB_END));
    const rise = (d) => PALM_Y + (SUNK_Y - PALM_Y) * climb(d) ** 3;
    const at = (d, extra = {}) => ({
      ...pathAt(d), y: rise(d) + (extra.lift ?? 0), yaw: yawAt(d), pitch: CLIMB_PITCH * climb(d) - (extra.lift ?? 0) * 1.5,
      walking: 1, twitch: 0, gait: 0, ...extra, opacity: level,
    });
    const d0 = CLIMB_END + 0.1;
    const gait0 = 1.5;

    if (t < tl.emerge) {
      const k = EASE.inOut(t / tl.emerge);
      return at(d0 * k, { gait: gait0 * k });
    }
    const afterEmerge = t - tl.emerge;
    if (afterEmerge < tl.crawl) {
      // Pull i of PULLS: the palm lifts, slides and drops in the first part,
      // then rests while the fingers reach for the next hold.
      const x = (afterEmerge / tl.crawl) * PULLS;
      const i = Math.min(PULLS - 1, Math.floor(x));
      const k = Math.min(1, (x - i) / PULL_SHARE);
      const e = EASE.inOut(k);
      const d = d0 + (LENGTH - d0) * ((i + e) / PULLS);
      return at(d, { gait: gait0 + i + Math.min(1, (x - i)), lift: k < 1 ? LIFT * Math.sin(Math.PI * k) : 0 });
    }
    const gaitEnd = gait0 + PULLS;
    const afterCrawl = afterEmerge - tl.crawl;
    if (afterCrawl < tl.pause) {
      // Stopped, the index finger twitches (not in Gentle).
      return at(LENGTH, { gait: gaitEnd, walking: 0, twitch: plan.gentle ? 0 : afterCrawl / 1000 + 1 });
    }
    const back = (afterCrawl - tl.pause) / tl.retreat;
    if (back >= 1) return at(0, { gait: gaitEnd, walking: 0 });
    // Slides back the way it came, fingertips dragging, into the dark.
    const d = LENGTH * (1 - EASE.inOut(back));
    return at(d, { gait: gaitEnd, walking: 0 });
  },
};
