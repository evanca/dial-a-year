// S02's choice as a scene: opens C02 once the machine is at DARE_PROMPT,
// sends each answer to the experience machine, and runs the dare's beats
// on its own cue timeline, so voice, captions and
// pictures fire together. Only answers the machine accepts do anything.
//
// `stage` is what the page does around the dialog:
//   wordsShown()    the floating words start (optional; S02 framing)
//   dareShown()     C02 is up (hide the room chrome)
//   toDial()        300 ms after Yes: start the camera move to the dial
//   operatorLine()  900 ms: show the Operator line
//   dialReady()     2100 ms: rim light up, S03 starts, focus to the dial
//   leave()         after Leave the Room has faded the dialog
// `voice` speaks cue IDs (src/audio/voice.js), each slot's current take
// (`takes`, src/audio/takes.js); `announce` writes one line to the hidden
// polite live region. The words shown stay the dare's own: `YOU. COWARD!` is
// air text, and OP_DIAL_01 has no take yet.
// `air` is the page's air layer (src/air-text/): with it, start() first
// forms the seven words on this timeline, then opens C02.
import { createTakes } from '../audio/takes.js';
import { COPY, WORDS } from './copy.js';
import { mountDare } from './dialog.js';
import { COWARD_CUES, OPEN_DELAY, TENSION_BED, WORDS_GROUPS, WORDS_HOLD, YES_CUES, wordsCues } from './timing.js';

export function createDareScene({ experience, timeline, loop, stage, voice = null, announce = () => {}, reduced = () => false, mount = mountDare, lend = [], air = null, takes = createTakes() }) {
  let dialog = null;
  let words = null;

  function run(cues) {
    timeline.play(cues, { now: loop.now() });
    loop.add((t) => timeline.update(t));
  }

  const send = (type) => experience.send({ type });
  const speak = (id) => {
    voice?.say(takes.next(id).id);
    announce(COPY[id]);
  };

  function onChoice(kind) {
    if (kind === 'YES' || kind === 'FINE') {
      if (send('YES')) run(YES_CUES);
    } else if (kind === 'NO') {
      if (send('NO')) run(COWARD_CUES);
    } else if (kind === 'BACK') {
      if (!send('BACK')) return;
      timeline.cancel();
      voice?.stop();
      dialog.backToDare();
    } else if (kind === 'LEAVE') {
      if (!send('LEAVE')) return;
      timeline.cancel();
      voice?.stop();
      dialog.fadeOut(() => {
        dialog = null;
        stage.leave();
      });
    }
  }

  const off = [
    timeline.on('DARE_OPEN', () => {
      if (dialog || experience.state.name !== 'DARE_PROMPT') return;
      dialog = mount({ onChoice, reduced: reduced(), now: loop.now, lend, air, words });
      stage.dareShown?.();
      dialog.open();
    }),
    ...[0, 1, 2, 3, 4, 5, 6].map((i) => timeline.on(`TXT_AIR_0${i + 1}`, () => words?.reveal(i))),
    timeline.on('WORDS_SETTLED', () => {
      words?.revealAll();
      words?.dim(WORDS_HOLD.opacity, WORDS_HOLD.duration);
      if (experience.state.name === 'WORDS_APPEARING') send('DONE');
    }),
    timeline.on('DARE_DISSOLVE', () => {
      words = null; // the dialog thins them away with the ticket
      dialog?.dissolve(() => (dialog = null));
    }),
    timeline.on('DARE_CAMERA', () => stage.toDial()),
    timeline.on('OP_DIAL_01', (cue) => {
      speak(cue.id);
      stage.operatorLine();
    }),
    timeline.on('DARE_DIAL_READY', () => stage.dialReady()),
    timeline.on('COWARD_BEGIN', () => dialog?.beginCoward()),
    timeline.on('AIR_COWARD_01', (cue) => speak(cue.id)),
    timeline.on('COWARD_CHOICES', () => dialog?.showCowardChoices()),
  ];

  return {
    get dialog() {
      return dialog;
    },
    get words() {
      return words;
    },
    // With an air layer: the seven words form one by one (at once when the
    // intro was skipped), then C02 opens. Without: C02 after its delay.
    start({ skipped = false } = {}) {
      dialog?.close();
      dialog = null;
      words?.remove();
      words = null;
      const bed = { at: 0, id: TENSION_BED, essential: true };
      if (!air) {
        run([bed, { at: skipped ? OPEN_DELAY.skipped : OPEN_DELAY.settled, id: 'DARE_OPEN', essential: true }]);
        return;
      }
      stage.wordsShown?.();
      words = air.show(WORDS, { id: 'dare-words', className: 'air-line--dare', manual: true, instant: skipped, groups: WORDS_GROUPS, announce });
      if (!skipped) return run(wordsCues(words.plan));
      words.dim(WORDS_HOLD.opacity, 0);
      run([bed, { at: OPEN_DELAY.skipped, id: 'DARE_OPEN', essential: true }]);
    },
    dispose() {
      off.forEach((fn) => fn());
      timeline.cancel();
      dialog?.close();
      dialog = null;
      words?.remove();
      words = null;
    },
  };
}
