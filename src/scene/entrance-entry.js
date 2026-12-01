import { createEntranceScene } from '../entrance/scene.js';
import { createEntranceSound } from '../entrance/sound.js';
import { createFrameLoop, createTimeline } from '../motion/index.js';
import { createEntranceStage } from './entrance-stage.js';

// The audio folder, relative to this page (and to the built site).
const AUDIO_ROOT = '../../public/assets/audio/';

// S01 in the app: the title card (src/entrance/title-card.js, styled
// by title-card.css), the pass into the room and Skip Intro, then
// `onHandOff({ skipped })` starts S02. Cues tick on a loop of their own that
// draws nothing; the stage asks the room's loop for a frame only when the
// picture changes. `director` is the shared audio director: Enter the Room
// unlocks it inside its click (with `onSoundOn` for the dial's ratchet);
// Continue Muted creates no AudioContext at all. A motion change while the
// card is up (Reduce Motion, the OS setting) stills or restarts its grain.
export function setupEntrance({ experience, settings, preference, director, loop, lights, room, goTo, announce, onHandOff, onSoundOn }) {
  const clock = createFrameLoop({ render() {} });
  const timeline = createTimeline();
  const sound = createEntranceSound({ director, root: AUDIO_ROOT });
  sound.preload();
  const stage = createEntranceStage({ lights, note: room.userData.note, go: goTo, loop, preference });
  const scene = createEntranceScene({
    experience, timeline, loop: clock, stage, settings, sound, announce, onHandOff,
    soundOn() {
      director.unlock();
      onSoundOn?.();
    },
    reduced: () => preference.reduced,
  });
  preference.subscribe((reduced) => scene.titleCard?.setReduced(reduced));
  return scene;
}
