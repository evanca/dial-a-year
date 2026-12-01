import { el } from '../ui/dom.js';
import { accepts } from '../experience/machine.js';
import { createFrameLoop, createTimeline } from '../motion/index.js';
import { COPY } from '../exit/copy.js';
import { createExitScene, exitShown } from '../exit/scene.js';
import { createExitSound } from '../exit/sound.js';
import { createExitStage } from './exit-stage.js';

// The audio folder, relative to this page (and to the built site).
const AUDIO_ROOT = '../../public/assets/audio/';
// The exit art, found from this module so the page may sit at `/` too.
const EXIT_ART = new URL('../../app/main/exit/', import.meta.url).href;
// The room is already on screen when the page opens. Where the S02 dare runs
// (dare-entry.js), it drives the machine and hands over `enterRoom`; where
// it does not (review and shared links), the app takes the way to the
// phone itself, as Skip Intro and "Yes, I dare." would.
const TO_PHONE = ['ENTER', 'SKIP', 'YES'];
// Review only (?exit=YYYY): the call that would bring the board, so the board
// variant can be opened before S07 exists.
const TO_BOARD = (year) => [
  { type: 'YEAR_JUDGED', result: { kind: 'valid', year } },
  ...['CALL', 'ANSWERED', 'CHOSEN', 'DONE', 'DONE', 'LOADED'].map((type) => ({ type })),
];

// Only from the way in: a late step (the microtask after ROOM_ENTERING)
// must never press SKIP in a later scene, such as the call or the tunnel.
const BEFORE_PHONE = new Set(['ENTRY', 'ROOM_ENTERING', 'ROOM_REVEAL', 'WORDS_APPEARING', 'DARE_PROMPT']);

function toPhone(experience) {
  for (const type of TO_PHONE) {
    if (BEFORE_PHONE.has(experience.state.name) && accepts(experience.state, type)) experience.send({ type });
  }
}

function exitButton(art) {
  return el('button', {
    type: 'button', className: 'utility-button utility-button--exit', id: 'exit-open',
    'aria-haspopup': 'dialog', title: COPY.BTN_GLOBAL_05,
  },
  el('img', { className: 'ex-door', src: `${art}door-icon.svg`, alt: '', width: 20, height: 20 }),
  el('span', { className: 'ex-label', text: COPY.BTN_GLOBAL_05 }));
}

// S09 in the app: the Exit utility button, C09-EXIT and its branches.
// `board()` is the live S07 board (year-entry.js), whose papers turn to
// dust on Dial Another Year. `whenDialShown` is the page's dial wait
// (dial-wait.js): Redial's focus waits on it for the camera to arrive.
// Lines and sounds tick on their own loop that draws nothing, so a caption
// on screen never redraws the 3D room. Under each spoken line the room's
// loops on `director` duck, and so does `music`, the board's music bed.
export function setupExit({
  experience, params, settings, preference, reactions, goTo, session, cluster, art = EXIT_ART, enterRoom = null, board = () => null,
  director, music = null, whenDialShown,
}) {
  const toRoom = enterRoom ?? (() => toPhone(experience));
  const clock = createFrameLoop({ render() {} });
  const timeline = createTimeline();
  const sound = createExitSound({ settings, root: AUDIO_ROOT, mix: director, music });
  const caption = el('p', { className: 'ex-caption', hidden: true });
  const live = el('p', { className: 'visually-hidden', 'aria-live': 'polite' });
  const button = exitButton(art);
  cluster.append(button);
  document.body.append(caption, live);

  const stage = createExitStage({
    reactions, goTo, session, exitButton: button, clock, preference,
    caption: {
      show(text) {
        caption.textContent = text;
        caption.hidden = false;
      },
      hide() {
        caption.hidden = true;
        caption.textContent = '';
      },
    },
    onRestart: toRoom,
    showTitle: enterRoom,
    board,
    whenDialShown,
  });
  const scene = createExitScene({
    experience, timeline, clock, stage, sound, settings,
    announce: (text) => (live.textContent = text),
    reduced: () => preference.reduced,
  });
  button.addEventListener('click', () => scene.open());

  const sync = (state) => (button.hidden = !exitShown(state));
  experience.subscribe((state) => {
    sync(state);
    // Explore the Room First (shared link) lands in the room, as S01 would.
    // The dare, where it runs, takes that step itself.
    if (!enterRoom && state.name === 'ROOM_ENTERING') queueMicrotask(() => toPhone(experience));
  });
  if (!enterRoom) toPhone(experience);
  sync(experience.state);

  const review = params.get('exit');
  if (review !== null) {
    const year = Number(review);
    if (year) TO_BOARD(year).forEach((event) => experience.send(event));
    scene.open();
  }
  return scene;
}
