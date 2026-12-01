// Plays S09's voice lines and sounds through media elements: one voice line
// at a time, and effects (hang-up, disconnect, the final ring) that overlap
// it, so a click never cuts the Operator off. The scene calls play() only
// from a choice the player made, so it always follows a user gesture.
// Nothing plays while sound is off (mute or Muted intensity), and muting
// stops what is playing. Each plays at its layer's level from the cue
// registry. A cue with no file is silent; its caption and the rest of the
// sequence still run.
// `mix` is the page's audio director, where the room's loops play: while a
// line speaks, room ambience and music duck (DIALOGUE_DUCK), as under the
// call's lines (src/call/sound.js), and so does `music`, the board's music
// bed when S09 opens from the board. Ducks only lower, so mute stays mute.
import { CUES, cueLevel } from '../audio/cues.js';
import { DIALOGUE_DUCK } from '../audio/ducks.js';
import { exitSoundUrl } from './voice-cues.js';

const NO_MIX = Object.freeze({ duck() {}, unduck() {} });
export const EXIT_DUCK = 'exitDialogue';

export function createExitSound({ settings, root, mix = NO_MIX, music = null, createAudio = (src) => new globalThis.Audio(src) }) {
  let current = null;
  const effects = new Set();

  function talking(on) {
    if (on) mix.duck(EXIT_DUCK, DIALOGUE_DUCK);
    else mix.unduck(EXIT_DUCK);
    music?.duck(on);
  }

  // `next`: another line starts at once, so the duck holds through the cut.
  function stopLine(next = false) {
    if (!current) return;
    current.pause();
    current = null;
    if (!next) talking(false);
  }

  function stop() {
    stopLine();
    for (const audio of effects) audio.pause();
    effects.clear();
  }

  const unsubscribe = settings.subscribe(() => {
    if (!settings.soundOn) stop();
  });

  function line(id, url) {
    stopLine(true);
    const audio = createAudio(url);
    audio.volume = cueLevel(id, { intensity: settings.values?.intensity });
    current = audio;
    talking(true);
    const finish = () => {
      if (current !== audio) return;
      current = null;
      talking(false);
    };
    audio.addEventListener?.('ended', finish);
    audio.addEventListener?.('error', finish);
    // A refused or missing file stays silent; captions carry the line.
    Promise.resolve(audio.play()).catch(finish);
    return audio;
  }

  return {
    // Returns the playing element, or null when nothing plays.
    play(id) {
      const voice = CUES[id]?.bus === 'voice';
      const url = exitSoundUrl(id, root);
      if (!url || !settings.soundOn) {
        if (voice) stopLine();
        return null;
      }
      if (voice) return line(id, url);
      const audio = createAudio(url);
      audio.volume = cueLevel(id, { intensity: settings.values?.intensity });
      const drop = () => effects.delete(audio);
      effects.add(audio);
      audio.addEventListener?.('ended', drop);
      Promise.resolve(audio.play()).catch(drop);
      return audio;
    },
    stop,
    dispose() {
      stop();
      unsubscribe();
    },
  };
}
