import { createExitScene } from '../exit/scene.js';
import { createExitSound } from '../exit/sound.js';
import { createFrameLoop, createTimeline } from '../motion/index.js';
import { el } from '../ui/dom.js';

const AUDIO_ROOT = '../../public/assets/audio/';

// S09 on a board with no room behind it, the board review (?board=YYYY) and
// the 2D fallback (board-only.js): the real exit scene (src/exit/), so
// Hang up and Escape open C09-EXIT and Dial Another Year runs its beats; its
// EXIT_DUST cue calls board.dissolve(). There is no 3D room, so the
// camera and lights beats do nothing here, and after Leave the page reloads
// in place of the S01 entrance. `music` is the board's bed, which steps back
// under each spoken line; with no director here, nothing else ducks.
export function setupBoardExit({ experience, settings, preference, board, music = null }) {
  const clock = createFrameLoop({ render() {} });
  const caption = el('p', { className: 'ex-caption', hidden: true });
  const live = el('p', { className: 'visually-hidden', 'aria-live': 'polite' });
  document.body.append(caption, live);
  let veil = null;
  let until = 0;

  const stage = {
    line(text, ms) {
      caption.textContent = text;
      caption.hidden = false;
      until = clock.now() + ms;
      clock.add((t) => (t < until ? true : ((caption.hidden = true), false)));
    },
    focusOpener: () => board()?.phone.focus(),
    dust: () => board()?.dissolve(),
    toDial() {},
    dialReady() {},
    holdFocus() {
      veil ??= el('div', { className: 'ex-black', tabIndex: -1 });
      veil.style.opacity = '0';
      document.body.append(veil);
      veil.focus();
    },
    hangUp() {},
    lightsOut() {},
    lightsOutNow() {},
    fade(ms) {
      if (!veil) stage.holdFocus();
      veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, fill: 'forwards' });
    },
    entrance: () => location.reload(),
  };
  return createExitScene({
    experience, timeline: createTimeline(), clock, stage, settings,
    sound: createExitSound({ settings, root: AUDIO_ROOT, music }),
    announce: (text) => (live.textContent = text),
    reduced: () => preference.reduced,
  });
}
