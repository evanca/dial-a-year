// One-shot registry cues (src/audio/cues.js) through media elements, for
// pages with no audio director (the board and artifact reviews). Each plays
// at its layer's level from the registry. Nothing plays while sound is off
// (mute or Muted intensity), and muting stops what is playing. A cue with no
// file is silent. Pools go round, one file per play.
import { cueLevel, cueUrl } from './cues.js';

export function createCueSound({ settings, root, createAudio = (src) => new globalThis.Audio(src) }) {
  const playing = new Set();
  const turns = new Map();

  function stop() {
    for (const audio of playing) audio.pause();
    playing.clear();
  }

  const unsubscribe = settings.subscribe(() => {
    if (!settings.soundOn) stop();
  });

  return {
    // Returns the playing element, or null when nothing plays.
    play(id) {
      const n = turns.get(id) ?? 0;
      turns.set(id, n + 1);
      const url = cueUrl(id, root, n);
      if (!url || !settings.soundOn) return null;
      const audio = createAudio(url);
      audio.volume = cueLevel(id, { intensity: settings.values?.intensity });
      playing.add(audio);
      const drop = () => playing.delete(audio);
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
