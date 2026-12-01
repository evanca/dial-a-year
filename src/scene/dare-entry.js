import { createAirText } from '../air-text/index.js';
import { createAudioDirector } from '../audio/director.js';
import { createCaptions } from '../audio/captions.js';
import { createCuePlayer } from '../audio/cue-player.js';
import { createVoice } from '../audio/voice.js';
import { VOICE_POOLS } from '../audio/voice-cues.js';
import { createDareScene } from '../dare/scene.js';
import { DARE_SOUNDS } from '../dare/sound-cues.js';
import { TENSION_BED, TENSION_OUT_MS } from '../dare/timing.js';
import { TITLE_OUT } from '../entrance/timing.js';
import { createFrameLoop, createTimeline } from '../motion/index.js';
import { createDareStage } from './dare-stage.js';
import { setupEntrance } from './entrance-entry.js';
import { createAnnouncer, createCaptionView } from './voice-ui.js';

// The audio folder and its voice recordings, relative to this page (and to
// the built site).
const AUDIO_ROOT = '../../public/assets/audio/';
const VOICE_ROOT = `${AUDIO_ROOT}voice/`;
// Review links, shared links and the dial view skip the dare.
const SKIP_PARAMS = ['view', 'year', 'share', 'reactions', 'artifact', 'exit', 'tunnel', 'haunt', 'roomReact'];

// S01 and S02 in the app. The page opens on S01's stand-in title card
// (entrance-entry.js); after the pass into the room, or Skip Intro, the
// floating words form (on the air layer) and C02 opens once they have
// settled. Voice plays through the shared audio director, which is created
// only by a gesture and only with sound on; captions follow the dare's cue
// timeline whether or not sound plays. No gesture on the title card unlocks
// audio by itself: only Enter the Room does, inside its click.
// `cluster` (Mute, Captions, Motion, Settings) moves into the dare while it
// is open, so the modal never makes it inert.
// `director` is the page's one audio director (main.js), shared with the dial.
// `whenDialShown` is the page's dial wait (dial-wait.js): the dial's focus
// waits on it for the camera to arrive.
export function setupDare({
  experience, params, settings, preference, loop, goTo, lights, room, cluster, onSoundOn, director = createAudioDirector({ settings }),
  whenDialShown,
}) {
  if (experience.state.name !== 'ENTRY' || SKIP_PARAMS.some((k) => params.has(k))) return null;

  const unlock = () => experience.state.name !== 'ENTRY' && settings.soundOn && director.unlock();
  for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, unlock, { capture: true });
  // Unmute is itself a click, so the context can start inside it.
  settings.subscribe(unlock);
  const voice = createVoice({ director, root: VOICE_ROOT });
  voice.preload(VOICE_POOLS.AIR_COWARD_01);
  const sfx = createCuePlayer({ director, root: AUDIO_ROOT, cues: DARE_SOUNDS });
  sfx.preload();

  // The dare's cues and captions tick on their own loop that draws nothing,
  // so a caption on screen never redraws the 3D room every frame.
  const clock = createFrameLoop({ render() {} });
  const timeline = createTimeline();
  const captions = createCaptions({ timeline, settings, now: clock.now, view: captionView() });
  function captionView() {
    const view = createCaptionView();
    return {
      show(text) {
        view.show(text);
        clock.add((t) => captions.update(t));
      },
      hide: view.hide,
    };
  }

  // One hidden polite live region for S01 and S02 (returned, so the sound
  // prompt announces through it too).
  const announce = createAnnouncer();
  // S01 hands over at WORDS_APPEARING (or DARE_PROMPT after Skip Intro).
  const entrance = setupEntrance({
    experience, settings, preference, director, loop, lights, room, goTo, announce, onSoundOn,
    onHandOff: ({ skipped }) => scene.start({ skipped }),
  });
  // The title card, on black: at load, and again after Leave the Room, here
  // and in the exit scene (returned as `enterRoom`).
  // The tension bed glides out with the room's loops.
  const enterRoom = () => {
    sfx.quiet(TITLE_OUT.full);
    entrance.showTitle();
  };
  // The air the words, the taunt and later Operator lines form in.
  const air = createAirText({ parent: document.body, reduced: () => preference.reduced });
  const stage = createDareStage({ goTo, lights, loop, preference, whenDialShown, onRestart: () => enterRoom() });
  const scene = createDareScene({
    experience, timeline, loop: clock, stage, voice, announce, reduced: () => preference.reduced, lend: [cluster], air,
  });
  // The dare's effects (the tension bed, the smoke whoosh, the laugh) ride
  // the same cue timeline; the bed leaves as the camera moves to the dial.
  timeline.on('*', (cue) => sfx.has(cue.id) && sfx.play(cue.id));
  timeline.on('DARE_CAMERA', () => sfx.end(TENSION_BED, TENSION_OUT_MS));
  // The caption speaks OP_DIAL_01 on the dial view, so the resting Operator
  // line at the bottom stays hidden there while captions are on.
  const syncCaptions = (values) => document.body.classList.toggle('captions-on', values.captions);
  settings.subscribe(syncCaptions);
  syncCaptions(settings.values);
  enterRoom();
  // For scripted screenshots, once a slow page has settled:
  // window.__dare.replay() plays the words again from the start, and
  // window.__entrance is the S01 scene (choose a button, skip()).
  window.__dare = {
    replay() {
      for (const type of ['SKIP', 'NO', 'LEAVE']) experience.send({ type });
      entrance.close();
      for (const type of ['ENTER', 'DONE', 'DONE']) experience.send({ type });
      scene.start({ skipped: false });
    },
  };
  window.__entrance = entrance;
  return { scene, enterRoom, air, entrance, announce };
}
