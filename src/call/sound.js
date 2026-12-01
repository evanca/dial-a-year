// Plays the call's voice lines and effects through media elements, after
// the S09 player (src/exit/sound.js), with three channels: one voice line at
// a time, effects that may overlap it (a loop, a ring cut short), and one
// music bed (src/audio/music-bed.js) that loops and fades. Loops, cuts and
// levels come from the cue registry (src/audio/cues.js). Nothing plays while
// sound is off, and muting stops what is playing. A cue with no file is
// silent; captions and the sequence still run on time.
// `mix` is the page's audio director, where the room's loops play: while a
// line speaks, its room ambience and music duck (DIALOGUE_DUCK) and so does
// the call's own music bed; still(on) is S04's stillness (STILL_DUCK), and
// nearSilence(on) the hush before the Operator answers (the
// SFX_PRE_SILENCE_01 duck), which takes over from it. Ducks only lower, so
// mute stays mute.
import { CUES, cueLevel } from '../audio/cues.js';
import { DIALOGUE_DUCK } from '../audio/ducks.js';
import { createMusicBed } from '../audio/music-bed.js';
import { callSoundUrl } from './sound-cues.js';

// S04: at 2400 ms the room goes still and its
// ambience dips 6 dB over 1200 ms; backing out brings it up over 1200 ms.
export const STILL_DUCK = Object.freeze({ buses: Object.freeze({ ambience: -6 }), attack: 1200, release: 1200 });
const PRE_SILENCE_DUCK = CUES.SFX_PRE_SILENCE_01.duck;
const NO_MIX = Object.freeze({ duck() {}, unduck() {} });

export function createCallSound({ settings, root, mix = NO_MIX, createAudio = (src) => new globalThis.Audio(src), timers = globalThis }) {
  let line = null; // { audio, end }
  const effects = new Map(); // audio → its end, once it stops for any reason
  const music = createMusicBed({ settings, root, createAudio, timers });

  function talking(on) {
    if (on) mix.duck('dialogue', DIALOGUE_DUCK);
    else mix.unduck('dialogue');
    music.duck(on);
  }

  // At its layer's level from the registry (Gentle lowers stingers).
  function start(id, url, { loop = false } = {}) {
    const audio = createAudio(url);
    audio.loop = loop;
    audio.volume = cueLevel(id, { intensity: settings.values?.intensity });
    return audio;
  }

  // `next`: another line starts at once, so the duck holds through the cut.
  function stopLine(next = false) {
    if (!line) return;
    const { audio, end } = line;
    line = null;
    audio.pause();
    end();
    if (next !== true) talking(false);
  }

  // Effects stop at once; the music bed glides out.
  function stopEffects() {
    const playing = [...effects];
    effects.clear();
    for (const [audio, end] of playing) {
      audio.pause();
      end();
    }
    music.stop();
  }

  // An effect cue as { audio, ended }: `ended` settles when it ends, fails,
  // is cut or is stopped. Null when nothing plays.
  function playEffect(id, { loop = false, cut = null } = {}) {
    const url = callSoundUrl(id, root);
    if (!url || !settings.soundOn) return null;
    const cue = CUES[id];
    if (cue.bus === 'music') return { audio: music.play(id), ended: null };
    const audio = start(id, url, { loop: loop || Boolean(cue.loop) });
    let end;
    const ended = new Promise((resolve) => (end = resolve));
    const drop = () => {
      effects.delete(audio);
      end();
    };
    effects.set(audio, end);
    audio.addEventListener?.('ended', drop);
    audio.addEventListener?.('error', drop);
    Promise.resolve(audio.play()).catch(drop);
    const ms = cut ?? cue.duration;
    if (ms) timers.setTimeout(() => {
      audio.pause();
      drop();
    }, ms);
    return { audio, ended };
  }

  const unsubscribe = settings.subscribe(() => {
    if (settings.soundOn) return;
    stopLine();
    stopEffects();
  });

  return {
    // True while a voice line is playing.
    get speaking() {
      return line !== null;
    },
    // Speaks a line. Returns { ended } (a promise that settles when the line
    // ends, fails or is cut), or null when nothing plays.
    voice(id) {
      const url = callSoundUrl(id, root);
      const plays = Boolean(url) && settings.soundOn;
      stopLine(plays);
      if (!plays) return null;
      const audio = start(id, url);
      let end;
      const ended = new Promise((resolve) => (end = resolve));
      const mine = { audio, end };
      talking(true);
      line = mine;
      const finish = () => {
        if (line === mine) {
          line = null;
          talking(false);
        }
        end();
      };
      audio.addEventListener?.('ended', finish);
      audio.addEventListener?.('error', finish);
      Promise.resolve(audio.play()).catch(finish);
      return { ended };
    },
    // An effect; `loop` (or a looping cue) repeats it until stopEffects(),
    // `cut` (or the cue's duration) stops it after ms. A music cue becomes
    // the bed.
    effect: (id, options) => playEffect(id, options)?.audio ?? null,
    // A one-shot effect the scene waits on (the chuckle): { ended }, a
    // promise that settles when it ends, fails, is cut, stopped or muted;
    // null when nothing plays (sound off, or no file yet).
    sting(id) {
      const played = playEffect(id);
      return played?.ended ? { ended: played.ended } : null;
    },
    // S04's stillness: on as the room goes still, off when the player backs
    // out to the dial. Set even with sound off, as the hush is.
    still(on) {
      if (on) mix.duck('still', STILL_DUCK);
      else mix.unduck('still');
    },
    // The near-silence before the Operator answers: on at 9500 ms, held
    // through the question, off when the line goes dead or the call ends.
    // Set even with sound off, so Unmute mid-call finds the room hushed.
    // The hush is deeper, so it replaces the stillness with no rise between.
    nearSilence(on) {
      if (on) {
        mix.duck('preSilence', PRE_SILENCE_DUCK);
        mix.unduck('still');
      } else mix.unduck('preSilence');
    },
    stopLine: () => stopLine(),
    stopEffects,
    stop() {
      stopLine();
      stopEffects();
      mix.unduck('still');
      mix.unduck('preSilence');
    },
    dispose() {
      stopLine();
      stopEffects();
      mix.unduck('still');
      mix.unduck('preSilence');
      music.dispose();
      unsubscribe();
    },
  };
}
