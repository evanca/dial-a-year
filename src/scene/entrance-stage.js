import { el } from '../ui/dom.js';
import { NOTE_START } from '../reactions/note-fall.js';
import { AT_REST, CAMERA, IN_BLACK, SKIP_BLACK } from '../entrance/timing.js';

// What the app page does to the picture in S01 (the `stage` of
// src/entrance/scene.js). The darkness is a black layer over the canvas
// (entrance.css); under it the room's lights rise by channel:
//   window      the violet window fill and the hemisphere fill
//   practicals  CRT, lava lamp and pumpkins (they follow `dialGlow`)
//   lamp        the hanging lamp, its pool on the note and the faint rim
// The layer also catches clicks, so the room cannot be used mid-pass.
// It sits under the utility cluster, so Mute and Settings stay in reach.
const CHANNELS = {
  window: ['moon', 'ambient'],
  practicals: ['dialGlow'],
  lamp: ['lamp', 'noteLight', 'rim'],
};

export function createEntranceStage({ lights, note, go, loop, preference }) {
  const body = document.body;
  const rest = {};
  for (const names of Object.values(CHANNELS)) for (const n of names) rest[n] = lights[n].intensity;
  const dark = el('div', { className: 'en-dark', tabIndex: -1 });
  body.append(dark);

  const setDark = (v) => (dark.style.opacity = String(v));
  function setLights(levels) {
    for (const [channel, names] of Object.entries(CHANNELS)) {
      for (const n of names) lights[n].intensity = rest[n] * levels[channel];
    }
    loop.request();
  }
  const cut = (view) => go(view, { duration: 0, reduced: 'cut' });

  return {
    title() {
      body.classList.add('at-entrance');
      setDark(1);
      setLights(IN_BLACK);
      note.rotation.z = NOTE_START.rz;
      // Reduced motion: no camera move at all; the room fades up at rest.
      cut(preference.reduced ? 'room' : 'establish');
    },
    picture(levels) {
      setDark(levels.dark);
      setLights(levels);
    },
    camera: () => go('room', { duration: CAMERA.duration, ease: CAMERA.ease, reduced: 'cut' }),
    sway(degrees) {
      note.rotation.z = NOTE_START.rz + (degrees * Math.PI) / 180;
      loop.request();
    },
    // 400 ms fade-to-black and back; under the black the lights jump to
    // rest and the camera cuts to the dare's framing.
    skip(atBlack) {
      const from = loop.now();
      const start = Number(dark.style.opacity) || 0;
      let covered = false;
      loop.add((t) => {
        const s = t - from;
        if (s < SKIP_BLACK) {
          setDark(start + (1 - start) * (s / SKIP_BLACK));
          loop.request();
          return true;
        }
        if (!covered) {
          covered = true;
          note.rotation.z = NOTE_START.rz;
          setLights(AT_REST);
          cut('dare');
          atBlack();
        }
        setDark(Math.max(0, 1 - (s - SKIP_BLACK) / SKIP_BLACK));
        loop.request();
        return s < SKIP_BLACK * 2;
      });
    },
    holdFocus: () => dark.focus(),
    done() {
      body.classList.remove('at-entrance');
    },
  };
}
