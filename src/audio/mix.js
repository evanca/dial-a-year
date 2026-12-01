// The mix as a pure function: which level each bus and the master should be
// at, given what is sounding and the player's settings.
// The director only applies
// it, so every rule here is unit-tested without Web Audio.

export const BUSES = ['ambience', 'foley', 'voice', 'music', 'stingers', 'historicalMedia'];

// Every level is at most 1: no bus can be louder than the player's volume.
export const BASE_LEVELS = Object.freeze({
  ambience: 0.5,
  foley: 0.8,
  voice: 1,
  music: 0.6,
  stingers: 0.8,
  historicalMedia: 1,
});

// Multipliers while a source plays on the key bus. A history clip wins over
// a voice line: the fiction steps aside for the real recording.
const DUCKS = {
  historicalMedia: { ambience: 0.2, foley: 0.3, voice: 0, music: 0, stingers: 0 },
  voice: { ambience: 0.3, music: 0 },
};

const GENTLE = { stingers: 0.5 };

const clamp01 = (v) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

export function mixLevels({ active, volume, soundOn, intensity }) {
  const duck = active.has('historicalMedia') ? DUCKS.historicalMedia : active.has('voice') ? DUCKS.voice : {};
  const gentle = intensity === 'gentle' ? GENTLE : {};
  const buses = {};
  for (const bus of BUSES) buses[bus] = clamp01(BASE_LEVELS[bus] * (duck[bus] ?? 1) * (gentle[bus] ?? 1));
  return { master: soundOn ? clamp01(volume) : 0, buses };
}
