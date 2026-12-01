import { el } from '../ui/dom.js';
import { accepts } from '../experience/machine.js';
import { createFrameLoop, createTimeline } from '../motion/index.js';
import { createAirText } from '../air-text/index.js';
import { createCallAir } from '../call/air-text.js';
import { createCallLines } from '../call/lines.js';
import { createCallScene } from '../call/scene.js';
import { createCallSound } from '../call/sound.js';
import { createCallStage } from './call-stage.js';

// The audio folder, relative to this page (and to the built site).
const AUDIO_ROOT = '../../public/assets/audio/';
const CALL_STATES = ['FINAL_WARNING', 'CALL_CONNECTING', 'CALLER_PROMPT', 'WRONG_NUMBER', 'CHOSEN_CONFIRMED'];

// The caption line: sound descriptions, with an optional speaker tag. Not
// live: the scene announces story text itself.
function captionView() {
  const tag = el('span', { className: 'cl-caption-tag' });
  const words = el('span');
  const node = el('p', { className: 'cl-caption', hidden: true }, tag, words);
  document.body.append(node);
  return {
    show(text, speaker) {
      tag.textContent = speaker ? `${speaker} ` : '';
      words.textContent = text;
      node.hidden = false;
    },
    hide() {
      node.hidden = true;
      tag.textContent = '';
      words.textContent = '';
    },
  };
}

// The whisper's line on the room's TV (S05). `glass` draws it on the TV's
// own screen in 3D (room/tv-text.js) and says whether it is readable there.
// When it is not (the TV off camera, as on a phone, or too small), the line
// shows in the caption's place as a small CRT screen of its own. Reduced
// motion and Gentle: a plain fade, no flicker. Not live: lines.js announces
// it. `body[data-tv-line]` says where it shows (glass or box), for the
// haunts' reading check and the browser test.
function tvView({ glass, calm }) {
  const words = el('span', { className: 'tv-line__words' });
  const node = el('p', { className: 'tv-line', hidden: true }, words);
  document.body.append(node);
  return {
    show(text) {
      const on = glass?.show(text) ?? false;
      document.body.dataset.tvLine = on ? 'glass' : 'box';
      if (on) return;
      words.textContent = text;
      node.classList.toggle('tv-line--moves', !calm());
      node.hidden = false;
    },
    hide() {
      glass?.hide();
      delete document.body.dataset.tvLine;
      node.hidden = true;
      words.textContent = '';
    },
  };
}

// S04 and S05 in the app. The dial reports each judged year here
// (`judged`), which moves the machine; the call scene follows the machine.
// Lines and sounds tick on their own loop that draws nothing, so a caption
// on screen never redraws the 3D room. `cluster` (Mute, Settings) rides
// inside each call card. The live call is on window.__call for review.
// `director` is the page's audio director, where the room's loops play: the
// call ducks them under its lines and hushes them before the answer.
// `whenDialShown` is the page's dial wait (dial-wait.js): the dial's focus
// waits on it for the camera to arrive. `tvText` draws the whisper's line
// on the room TV's glass (room/tv-text.js, made in main.js).
export function setupCall({ experience, settings, preference, reactions, goTo, session, cluster, director, whenDialShown, tvText }) {
  const clock = createFrameLoop({ render() {} });
  const live = el('p', { className: 'visually-hidden', 'aria-live': 'polite' });
  const status = el('p', { className: 'cl-status', hidden: true });
  document.body.append(status, live);

  const lines = createCallLines({
    air: createCallAir({ air: createAirText({ parent: document.body, reduced: () => preference.reduced }) }),
    caption: captionView(), tv: tvView({ glass: tvText, calm: () => preference.reduced || settings.values.intensity === 'gentle' }), clock, settings,
    announce: (text) => (live.textContent = text),
  });
  const scene = createCallScene({
    experience, timeline: createTimeline(), clock, lines,
    stage: createCallStage({ goTo, reactions, session, status, whenDialShown }),
    sound: createCallSound({ settings, root: AUDIO_ROOT, mix: director }),
    reduced: () => preference.reduced,
    lend: [cluster],
  });

  // The room's chrome (view button, resting Operator line) waits during the call.
  experience.subscribe((state) => document.body.classList.toggle('in-call', CALL_STATES.includes(state.name)));

  function judged(result) {
    if (!accepts(experience.state, 'YEAR_JUDGED')) return;
    experience.send({ type: 'YEAR_JUDGED', result });
    // A rejection is S03's own reaction; the machine goes straight back.
    if (experience.state.name === 'YEAR_REJECTION') experience.send({ type: 'DONE' });
  }

  window.__call = { scene, experience, tvText };
  return { scene, judged };
}
