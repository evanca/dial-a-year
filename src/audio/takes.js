// Which recorded take a voice slot plays now: the least recently
// heard of its pool (src/audio/voice-cues.js VOICE_POOLS), remembered for
// the session by src/audio/line-memory.js. Each scene asks here and shows
// the take's text, so the caption is the line spoken. A slot with no pool
// plays itself, with the scene's own copy (`text` null).
import { createLineMemory } from './line-memory.js';
import { VOICE_POOLS, VOICE_TEXT } from './voice-cues.js';

export function createTakes({ memory = createLineMemory() } = {}) {
  const named = (id) => ({ id, text: VOICE_TEXT[id] ?? null });

  return {
    memory,
    // A new take for `slot`, from `pool` (VOICE_POOLS by default): { id, text }.
    next(slot, pool = VOICE_POOLS[slot]) {
      if (!pool?.length) return { id: slot, text: null };
      return named(memory.pick(pool, { first: 1 })[0]);
    },
    // The take `next` gave `slot` last, or a new one when it gave none.
    last(slot) {
      const pool = VOICE_POOLS[slot];
      const id = pool && memory.latest(pool);
      return id ? named(id) : this.next(slot);
    },
  };
}
