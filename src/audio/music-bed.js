// One music bed at a time through a media element, for scenes
// that play sound without the audio director (the call, the corkboard). A
// bed loops, rises from silence over its cue's fadeIn and leaves over its
// fadeOut, then stops. Its level is the music layer's (cueLevel), lowered
// by duck(true) while the player reads or listens to something else.
// Mute stops it at once; Unmute brings the wanted bed back, faded in.
import { CUES, cueLevel, cueUrl } from './cues.js';

const STEP_MS = 50;
const DUCK = 0.4;

export function createMusicBed({ settings, root, createAudio = (src) => new globalThis.Audio(src), timers = globalThis }) {
  let bed = null; // { id, audio, token }
  let wanted = null;
  let ducked = false;

  const level = (id) => cueLevel(id, { intensity: settings.values?.intensity }) * (ducked ? DUCK : 1);

  // Steps the volume to `to` over `ms`; a newer glide on the same bed wins.
  function glide(b, to, ms, done = () => {}) {
    const token = {};
    b.token = token;
    const from = b.audio.volume;
    const steps = Math.max(1, Math.round(ms / STEP_MS));
    let i = 0;
    const tick = () => {
      if (b.token !== token) return;
      i += 1;
      b.audio.volume = Math.min(1, Math.max(0, from + ((to - from) * i) / steps));
      if (i < steps) timers.setTimeout(tick, STEP_MS);
      else done();
    };
    timers.setTimeout(tick, STEP_MS);
  }

  function leave(ms) {
    const b = bed;
    bed = null;
    if (!b) return;
    glide(b, 0, ms ?? CUES[b.id].fadeOut ?? 0, () => b.audio.pause());
  }

  function start(id) {
    const url = cueUrl(id, root);
    if (!url || !settings.soundOn) return null;
    const audio = createAudio(url);
    audio.loop = true;
    audio.volume = 0;
    bed = { id, audio, token: null };
    Promise.resolve(audio.play()).catch(() => {});
    glide(bed, level(id), CUES[id].fadeIn ?? 0);
    return audio;
  }

  const unsubscribe = settings.subscribe(() => {
    if (!settings.soundOn && bed) {
      bed.token = null;
      bed.audio.pause();
      bed = null;
    } else if (settings.soundOn && wanted && !bed) start(wanted);
  });

  return {
    get playing() {
      return bed?.id ?? null;
    },
    // Starts a bed (the one playing glides out); returns its element or null.
    play(id) {
      if (CUES[id]?.bus !== 'music') throw new Error(`music bed: "${id}" is not a music cue`);
      wanted = id;
      if (bed?.id === id) return bed.audio;
      leave();
      return start(id);
    },
    // Scene exit: the bed glides out over `ms` (its fadeOut) and stops.
    stop(ms) {
      wanted = null;
      leave(ms);
    },
    duck(on) {
      ducked = Boolean(on);
      if (bed) glide(bed, level(bed.id), 600);
    },
    dispose() {
      wanted = null;
      leave(0);
      unsubscribe();
    },
  };
}
