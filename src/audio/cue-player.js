// Plays registry cues (src/audio/cues.js) on the shared audio director:
// ambience loops and one-shots for any scene. Files are fetched early (no
// gesture needed) and decoded only once audio is unlocked, so Continue
// Muted creates no AudioContext and plays nothing. Loops whose cue has
// fired are "wanted": if sound arrives later (Unmute), they start then, at
// their bed level, faded in over 1500 ms. A cue with no file is silent.
// `cues` is a scene's map (pickCues): the cues it may play. A loop with a
// `duck` holds that mix duck (ducks.js) while it is wanted, even muted or
// before its file decodes, and lets it go as the loop ends.
import { cueFiles, cueUrl } from './cues.js';

const LATE_FADE_MS = 1500;

export function createCuePlayer({ director, root, cues, fetch = globalThis.fetch, timers = globalThis }) {
  const bytes = new Map();
  const buffers = new Map();
  const loops = new Map();
  const wanted = new Set();
  const turns = new Map();
  // The latest fade asked for while a loop was still decoding wins.
  const nextFade = new Map();

  // `n`: which file of a pool.
  function load(id, n) {
    const url = cueUrl(id, root, n);
    if (!bytes.has(url)) {
      bytes.set(url, url
        ? Promise.resolve().then(() => fetch(url)).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null)
        : Promise.resolve(null));
    }
    return bytes.get(url);
  }

  function decoded(id, n) {
    if (!director.unlocked) return Promise.resolve(null);
    const key = cueUrl(id, root, n);
    if (!buffers.has(key)) buffers.set(key, load(id, n).then((b) => (b ? director.decode(b) : null)).catch(() => null));
    return buffers.get(key);
  }

  async function start(id, fadeIn) {
    const cue = cues[id];
    if (cue.loop) {
      const running = loops.get(id);
      if (running?.playing) return running.fade(cue.gain, fadeIn);
      nextFade.set(id, fadeIn);
    }
    const n = turns.get(id) ?? 0;
    turns.set(id, n + 1);
    const buffer = await decoded(id, n);
    if (!buffer || (cue.loop && (!wanted.has(id) || loops.get(id)?.playing))) return null;
    const ms = cue.loop ? nextFade.get(id) : fadeIn;
    const handle = director.play({
      bus: cue.bus, buffer, loop: Boolean(cue.loop), gain: cue.gain, fadeIn: ms, duration: cue.duration ?? 0, rate: cue.rate ?? 1,
    });
    if (cue.loop) loops.set(id, handle);
    return handle;
  }

  function want(id) {
    wanted.add(id);
    if (cues[id].duck) director.duck(id, cues[id].duck);
  }

  director.onUnlock(() => wanted.forEach((id) => start(id, LATE_FADE_MS)));

  return {
    preload() {
      for (const id of Object.keys(cues)) cueFiles(id).forEach((_, n) => load(id, n));
    },
    has: (id) => id in cues,
    // Resolves the playing handle, or null when nothing played.
    play(id) {
      const cue = cues[id];
      if (!cue) throw new Error(`cue player: unknown cue "${id}"`);
      if (cue.loop) want(id);
      return start(id, cue.fadeIn ?? 0);
    },
    // Skip: every loop the scene would have reached, at its bed level, fast.
    bed(ms) {
      for (const [id, cue] of Object.entries(cues)) {
        if (!cue.loop) continue;
        want(id);
        start(id, ms);
      }
    },
    end,
    // Every loop glides to silence, stops and is no longer wanted.
    quiet(ms) {
      for (const id of new Set([...loops.keys(), ...wanted])) end(id, ms);
    },
  };

  // One loop (a music bed) glides out over `ms` (its fadeOut by default),
  // then stops, unless it was asked for again meanwhile. Its duck lets go
  // over the same time, so the room comes back as the loop leaves.
  function end(id, ms = cues[id]?.fadeOut ?? 0) {
    if (wanted.has(id) && cues[id]?.duck) director.unduck(id, ms > 0 ? ms : undefined);
    wanted.delete(id);
    const handle = loops.get(id);
    if (!handle?.playing) return;
    handle.fade(0, ms);
    timers.setTimeout(() => wanted.has(id) || handle.stop(), ms);
  }
}
