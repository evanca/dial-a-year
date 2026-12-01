// Spoken lines on the director's voice bus. Files are fetched early (no
// gesture needed) and decoded once audio is unlocked; before that, or with a
// missing file, say() stays silent and the scene goes on, since captions
// carry every line. One line at a time: a new line or stop() cuts the last,
// including one still decoding.
import { voiceUrl } from './voice-cues.js';

export function createVoice({ director, root, fetch = globalThis.fetch }) {
  const bytes = new Map();
  const buffers = new Map();
  let current = null;
  let turn = 0;

  function load(id) {
    if (!bytes.has(id)) {
      const url = voiceUrl(id, root);
      bytes.set(id, url ? Promise.resolve().then(() => fetch(url)).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null) : Promise.resolve(null));
    }
    return bytes.get(id);
  }

  function decoded(id) {
    if (!director.unlocked) return Promise.resolve(null);
    if (!buffers.has(id)) buffers.set(id, load(id).then((b) => (b ? director.decode(b) : null)).catch(() => null));
    return buffers.get(id);
  }

  function stop() {
    turn += 1;
    current?.stop();
    current = null;
  }

  return {
    preload(ids) {
      ids.forEach(load);
    },
    // Resolves the playing handle, or null when nothing was played.
    async say(id) {
      stop();
      const mine = turn;
      const buffer = await decoded(id);
      if (!buffer || mine !== turn) return null;
      current = director.play({ bus: 'voice', buffer });
      return current;
    },
    stop,
  };
}
