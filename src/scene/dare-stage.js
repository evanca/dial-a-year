import { el } from '../ui/dom.js';
import { CSS_EASE, motionFor } from '../dare/timing.js';
import { after, fade } from '../dare/animate.js';
import { createTween } from '../motion/index.js';

const RIM_MS = 800;
// What the practicals (lava lamp, CRT, pumpkins) keep of their rest level
// while the dial light is out for the dare.
export const DARE_PRACTICALS = 0.4;

// What the app page does around the dare (the `stage` of
// src/dare/scene.js): hides the room's chrome while C02 is up, moves the
// camera, brings the dial's rim light up, and after Leave the Room fades to
// black and hands over to S01 (`onRestart` shows its title card on black).
// `loop` draws the room (rim light). `whenDialShown(fn)` runs fn once the
// dial panel is on screen and returns a cancel (dial-wait.js): the dial takes
// focus when the camera has arrived, however slow the move; going back to
// the dare or leaving drops it.
export function createDareStage({
  goTo, lights, loop, preference, onRestart,
  whenDialShown = (fn) => (fn(), () => {}),
}) {
  const body = document.body;
  const panel = document.getElementById('dial-panel');
  const glow = lights.dialGlow;
  const rest = glow.intensity;
  const rim = createTween([rest]);
  let cancelFocus = () => {};

  function setRim(value) {
    glow.intensity = value;
    lights.practicalHold = DARE_PRACTICALS * (1 - value / rest);
    loop.request();
  }

  function rimTo(value, duration, ease) {
    if (preference.reduced || !duration) {
      rim.set([value]);
      return setRim(value);
    }
    rim.to([value], { now: loop.now(), duration, ease });
    loop.add((t) => {
      const moving = rim.update(t);
      setRim(rim.value[0]);
      return moving;
    });
  }

  // S02's own framing (in portrait it keeps the note in view above the
  // ticket) and the room's chrome hidden. The dial light goes out for the
  // dare, gently, after S01 brought it up; the practicals only dim with it.
  function atDare() {
    cancelFocus();
    body.classList.add('at-dare');
    body.classList.remove('dare-taken');
    goTo('dare');
    rimTo(0, RIM_MS, 'inOut');
  }

  return {
    // The floating words start; C02 follows on the same framing.
    wordsShown: atDare,
    dareShown: atDare,
    toDial: () => goTo('dial'),
    // From here the caption speaks OP_DIAL_01; the bottom resting line stays
    // hidden on the dial view (dare.css), so the words show once.
    operatorLine() {
      body.classList.remove('at-dare');
      body.classList.add('dare-taken');
    },
    dialReady() {
      rimTo(rest, RIM_MS, 'out');
      cancelFocus = whenDialShown(() => panel.focus());
    },
    // The black (exit/exit.css) holds focus while it falls; S01's title card
    // then comes up on its own black, which takes over.
    leave() {
      cancelFocus();
      const m = motionFor(preference.reduced);
      const veil = el('div', { className: 'ex-black', tabIndex: -1 });
      body.append(veil);
      veil.focus();
      after(fade(veil, 0, 1, { duration: m.leave.black, easing: CSS_EASE.inOut }), () => {
        body.classList.remove('at-dare', 'dare-taken');
        lights.practicalHold = 0; // S01 opens from full dark
        onRestart();
        veil.remove();
      });
    },
  };
}
