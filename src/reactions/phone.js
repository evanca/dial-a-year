import { keys, shake, delay, sum } from '../motion/tracks.js';

// Physical reactions of the room for every dial and call outcome (spec S03
// table, S04, S05, S09).
// Data only: the scene binds each channel to a light, a rotation or a pose.
//
// Channels and their rest values:
//   rim, dialGlow, lamp, noteLight  light strength multipliers (1)
//   window         the violet window light's strength (1)
//   lava, crt, pumpkins  each practical's glow and light, on top of dialGlow (1)
//   crimson        0–1 tint of the room toward dark crimson (0)
//   chill          0–1 tint of the room's fill toward cold storm blue (0)
//   lightning      0–1 window flash on the room's shared flash channel (0)
//   phoneTilt      phone rotation, radians (0)
//   dialTwitch     finger-wheel rotation, radians (0)
//   receiverLift   0 on the cradle … 1 floating above it (0)
//   receiverShake  receiver rotation, radians (0)
//   noteFall       0 pinned … 1 lying on the desk (0)
//   stretch        0–1 room stretching inward (0)
//   shakeX, shakeY camera shake, scene units (0)
//
// Safety: at most one flash per reaction and never more than 3 per second
// (WCAG 2.3.1), and no frame more than 10% brighter than the room at rest
// (tests check every frame against the
// upper-bound model in brightness.js). Gentle intensity and reduced motion have no flash, only
// a slow glow, and no camera shake.

const DEG = Math.PI / 180;

export const CHANNELS = {
  rim: 1, dialGlow: 1, lamp: 1, noteLight: 1, window: 1, lava: 1, crt: 1, pumpkins: 1,
  crimson: 0, chill: 0, lightning: 0, phoneTilt: 0, dialTwitch: 0,
  receiverLift: 0, receiverShake: 0, noteFall: 0, stretch: 0, shakeX: 0, shakeY: 0,
};

const cameraShake = (amplitude, cycles) => ({
  shakeX: shake({ amplitude, frequency: 9, cycles, decay: 3 }),
  shakeY: shake({ amplitude: amplitude * 0.6, frequency: 7, cycles: cycles * 0.8, decay: 3 }),
});

// Before 1940: crimson light, a receiver screech and a low boom.
const TOO_OLD_CUES = [{ at: 0, id: 'SFX_SCREECH_01' }, { at: 0, id: 'SFX_BOOM_01' }];
const tooOld = {
  id: 'too-old',
  cues: TOO_OLD_CUES,
  tracks: {
    rim: keys([[0, 1], [250, 3.6, 'out'], [850, 3.6], [1750, 1, 'inOut']]),
    crimson: keys([[0, 0], [250, 0.6, 'out'], [850, 0.6], [1750, 0, 'inOut']]),
  },
  reduced: {
    cues: TOO_OLD_CUES,
    tracks: {
      rim: keys([[0, 1], [400, 2.3, 'inOut'], [1200, 2.3], [1600, 1, 'inOut']]),
      crimson: keys([[0, 0], [400, 0.3, 'inOut'], [1200, 0.3], [1600, 0, 'inOut']]),
    },
  },
};

// 2026: the hum cuts out, one sharp click.
const current = {
  id: 'current',
  cues: [{ at: 0, id: 'SFX_HUM_CUT_01' }, { at: 200, id: 'SFX_CLICK_01' }],
  tracks: {
    dialGlow: keys([[0, 1], [200, 0.4, 'out'], [1400, 0.4], [2200, 1, 'inOut']]),
    lamp: keys([[0, 1], [200, 0.55, 'out'], [1400, 0.55], [2200, 1, 'inOut']]),
  },
  reduced: {
    cues: [{ at: 0, id: 'SFX_HUM_CUT_01' }, { at: 200, id: 'SFX_CLICK_01' }],
    tracks: {
      dialGlow: keys([[0, 1], [400, 0.4, 'inOut'], [1400, 0.4], [1800, 1, 'inOut']]),
      lamp: keys([[0, 1], [400, 0.55, 'inOut'], [1400, 0.55], [1800, 1, 'inOut']]),
    },
  },
};

// 2027+: the house power sags, then one lightning strike with a thunder
// burst; the room goes cold blue and the phone shudders. The drama is in
// the dark beat before the strike, the colour, the shake and the sound,
// not in the room's brightness: the strike peaks at 0.14 on the flash
// channel, a frame-mean rise of at most 9.7% over rest (brightness.js), and
// the lamp, dial glow and note light are still sagged at its peak. The
// lightning is in the window: the sky and glass flare at least 70% over
// rest even through the window sag (src/lightning/window-look.js), against
// a darker room.
export const FUTURE_STRIKE_MS = 240;
export const FUTURE_FLASH = 0.14;
export const FUTURE_GLOW = 0.08;
const SAG = { lamp: 0.5, dialGlow: 0.4, noteLight: 0.5, window: 0.6 };
const sag = (to) => keys([[0, 1], [FUTURE_STRIKE_MS, to, 'inOut'], [FUTURE_STRIKE_MS + 700, to], [FUTURE_STRIKE_MS + 1700, 1, 'inOut']]);
// Reduced motion and Gentle: a slow glow, never a flash.
const futureGlow = {
  lightning: keys([[0, 0], [600, FUTURE_GLOW, 'inOut'], [1500, 0, 'inOut']]),
  chill: keys([[0, 0], [600, 0.8, 'inOut'], [1400, 0.8], [2200, 0, 'inOut']]),
};
const THUNDER = [{ at: FUTURE_STRIKE_MS, id: 'SFX_THUNDER_01' }];
const future = {
  id: 'future',
  cues: THUNDER,
  tracks: {
    ...Object.fromEntries(Object.entries(SAG).map(([name, to]) => [name, sag(to)])),
    lightning: delay(FUTURE_STRIKE_MS, keys([[0, 0], [160, FUTURE_FLASH, 'out'], [860, 0, 'in']])),
    chill: keys([[0, 0], [FUTURE_STRIKE_MS, 0.3, 'in'], [FUTURE_STRIKE_MS + 160, 1, 'out'], [FUTURE_STRIKE_MS + 900, 1], [FUTURE_STRIKE_MS + 1900, 0, 'inOut']]),
    phoneTilt: delay(FUTURE_STRIKE_MS + 120, shake({ amplitude: 0.6 * DEG, frequency: 8.33, cycles: 3 })),
    ...Object.fromEntries(Object.entries(cameraShake(0.014, 4)).map(([k, t]) => [k, delay(FUTURE_STRIKE_MS, t)])),
  },
  reduced: { cues: THUNDER, tracks: futureGlow },
  gentle: {
    cues: THUNDER,
    tracks: {
      ...futureGlow,
      phoneTilt: delay(FUTURE_STRIKE_MS, shake({ amplitude: 0.3 * DEG, frequency: 8.33, cycles: 3 })),
    },
  },
};

// Too few digits: an impatient twitch of the wheel, a tick and a hiss.
const tooShort = {
  id: 'too-short',
  cues: [{ at: 0, id: 'SFX_TICK_01' }, { at: 120, id: 'SFX_HISS_01' }],
  tracks: { dialTwitch: keys([[0, 0], [80, 3 * DEG, 'out'], [240, 0, 'inOut']]) },
  reduced: { cues: [{ at: 0, id: 'SFX_TICK_01' }, { at: 120, id: 'SFX_HISS_01' }], tracks: {} },
};

// Valid year: the phone vibrates, the receiver trembles, the note tears
// free and falls onto the desk.
const NOTE_FALL_MS = 1700;
const valid = {
  id: 'valid',
  cues: [
    { at: 0, id: 'OP_VALID_01' },
    // The phone's vibration, heard (horror/valid_phone_rattle).
    { at: 0, id: 'SFX_RATTLE_01' },
    // Tied to the note: they keep time with it whatever else is interrupted.
    { at: 400, id: 'SFX_PAPER_TEAR_01', channel: 'noteFall' },
    { at: 400 + NOTE_FALL_MS, id: 'SFX_PAPER_LAND_01', channel: 'noteFall', essential: true },
  ],
  tracks: {
    phoneTilt: shake({ amplitude: 0.4 * DEG, frequency: 8.33, cycles: 2 }),
    receiverShake: sum(
      shake({ amplitude: 1.2 * DEG, frequency: 10, cycles: 12, decay: 1.2 }),
      delay(300, shake({ amplitude: 0.6 * DEG, frequency: 13, cycles: 10, decay: 2 })),
    ),
    noteFall: delay(400, keys([[0, 0], [NOTE_FALL_MS, 1]])),
  },
  reduced: {
    cues: [{ at: 0, id: 'OP_VALID_01' }, { at: 401, id: 'SFX_PAPER_LAND_01', channel: 'noteFall', essential: true }],
    tracks: { noteFall: keys([[0, 0], [400, 0], [401, 1]]) },
  },
  // A second valid year leaves a note that already fell on the desk.
  lasting: ['noteFall'],
};

// The call: the receiver lifts off the cradle by itself and floats.
const call = {
  id: 'call',
  cues: [{ at: 0, id: 'SFX_RECEIVER_LIFT_01' }],
  tracks: {
    receiverLift: keys([[0, 0], [1600, 1, 'inOut']]),
    receiverShake: delay(1600, shake({ amplitude: 0.8 * DEG, frequency: 0.5, cycles: 3, decay: 0.3 })),
  },
  reduced: {
    cues: [{ at: 0, id: 'SFX_RECEIVER_LIFT_01' }],
    tracks: { receiverLift: keys([[0, 0], [400, 1, 'inOut']]) },
  },
};

// Skip during call setup: the receiver goes to its floating rest from
// wherever it is, in the 300 ms the camera takes to fade.
const liftNow = {
  id: 'lift-now',
  tracks: {
    receiverLift: keys([[0, 'current'], [300, 1, 'out']]),
    receiverShake: keys([[0, 'current'], [300, 0, 'out']]),
  },
};

// Call setup: the receiver trembles on the cradle before it lifts.
const tremble = {
  id: 'tremble',
  tracks: { receiverShake: shake({ amplitude: 0.8 * DEG, frequency: 14, cycles: 8.4, decay: 2 }) },
  reduced: { tracks: {} },
  gentle: { tracks: {} },
};

// Each ring of the line: the dial face glows 15% brighter and falls back.
const ring = {
  id: 'ring',
  tracks: { dialGlow: keys([[0, 1], [200, 1.15, 'out'], [400, 1, 'inOut']]) },
  reduced: { tracks: {} },
};

// Chosen: the room stretches inward before the tunnel. Silent: the S05
// whisper is WHISPER_01, played by the call before Continue, and the
// tunnel's side pass fires WHISPER_02 itself.
const stretch = {
  id: 'stretch',
  tracks: { stretch: keys([[0, 0], [2200, 1, 'in']]) },
  reduced: { tracks: {} },
};

// Wrong number: the receiver slams down.
// The receiver falls from wherever it is (on the cradle it just jolts).
const slamDown = (ms, ease) => ({
  receiverLift: keys([[0, 'current'], [ms, 0, ease]]),
  receiverShake: keys([[0, 'current'], [ms, 0, ease]]),
});
const slam = {
  id: 'slam',
  cues: [{ at: 180, id: 'SFX_SLAM_01', channel: 'receiverLift', essential: true }],
  tracks: {
    ...slamDown(180, 'in'),
    phoneTilt: delay(180, shake({ amplitude: 0.8 * DEG, frequency: 9, cycles: 3 })),
    ...Object.fromEntries(Object.entries(cameraShake(0.008, 3)).map(([k, t]) => [k, delay(180, t)])),
  },
  reduced: {
    cues: [{ at: 300, id: 'SFX_SLAM_01', channel: 'receiverLift', essential: true }],
    tracks: slamDown(300, 'inOut'),
  },
  gentle: {
    cues: [{ at: 180, id: 'SFX_SLAM_01', channel: 'receiverLift', essential: true }],
    tracks: {
      ...slamDown(180, 'in'),
      phoneTilt: delay(180, shake({ amplitude: 0.4 * DEG, frequency: 9, cycles: 3 })),
    },
  },
};

// Exit: the 90s room's lights go out one by one, 450 ms
// apart, each with a last flicker. The hanging lamp takes the desk lights
// it motivates with it; the window drops to 15% and stays, so the room ends
// dim violet, never pitch black.
export const LIGHTS_OUT = Object.freeze([
  { name: 'lava lamp', channels: ['lava'], to: 0 },
  { name: 'CRT', channels: ['crt'], to: 0 },
  { name: 'pumpkins', channels: ['pumpkins'], to: 0 },
  { name: 'hanging lamp', channels: ['lamp', 'dialGlow', 'noteLight', 'rim'], to: 0 },
  { name: 'window', channels: ['window'], to: 0.15 },
]);
const LIGHT_STEP_MS = 450;
const lightsOutTracks = (track) => Object.fromEntries(LIGHTS_OUT.flatMap(({ channels, to }, i) =>
  channels.map((name) => [name, delay(i * LIGHT_STEP_MS, track(to))])));
const lightsOutCues = () => LIGHTS_OUT.map((_, i) => ({ at: i * LIGHT_STEP_MS, id: 'SFX_LIGHT_OFF_01' }));
// A flicker from full down to `to`: 1 → 0.55 → 0.9 → off, scaled above `to`.
const flickerOut = (to) => keys([[0, 1], [60, to + 0.55 * (1 - to)], [110, to + 0.9 * (1 - to)], [230, to, 'out']]);
const lightsOut = {
  id: 'lights-out',
  cues: lightsOutCues(),
  tracks: lightsOutTracks(flickerOut),
  reduced: {
    cues: lightsOutCues(),
    tracks: lightsOutTracks((to) => keys([[0, 1], [300, to, 'inOut']])),
  },
};

export const REACTIONS = { tooOld, current, future, tooShort, valid, tremble, call, liftNow, ring, stretch, slam, lightsOut };

// A lightning flash may not start again this soon after the last one, so a
// held Enter key resubmitting a future year cannot strobe the room
// (WCAG 2.3.1: no more than three flashes in any second).
export const FLASH_GAP_MS = 1000;

// Returns gate(reaction, now): false when a flashing reaction comes too soon.
export function createFlashGate(gap = FLASH_GAP_MS) {
  let last = -Infinity;
  return (reaction, now) => {
    if (!reaction?.tracks?.lightning) return true;
    if (now - last < gap) return false;
    last = now;
    return true;
  };
}

// The reaction for a judged year (see src/dial/year.js).
export function reactionForYear(kind) {
  return {
    'too-short': tooShort, 'too-old': tooOld, current, future, valid,
  }[kind] ?? null;
}
