// S09 as a scene: opens C09-EXIT from the phone or the board, sends each
// choice to the experience machine and runs its beats on the scene's own cue
// timeline, so lines, sounds and pictures fire together.
//
// `stage` is what the page does around the dialog:
//   line(text, ms)     show a spoken line in the caption line for ms
//   focusOpener()      focus back on the control that opened the dialog
//   dust()             the board's papers turn to dust (Redial)
//   toDial()           camera to the dial, buffer cleared (Redial)
//   dialReady()        focus the dial panel (Redial)
//   holdFocus()        keep focus off <body> during the Leave sequence
//   hangUp()           settle the room: the handset back on the cradle
//   lightsOut()        the lights-out reaction
//   lightsOutNow(ms)   the lights still on go out together (skip)
//   fade(ms)           fade to black
//   entrance()         after LEAVE: the S01 entrance, focus on its first control
// `sound.play(id)` sounds a cue (silent with sound off or no file);
// `announce(text)` writes the hidden polite live region, once per line.
import { createTakes } from '../audio/takes.js';
import { EXIT_LINES } from './voice-cues.js';
import { accepts } from '../experience/machine.js';
import { mountExitDialog } from './dialog.js';
import { leaveCues, REDIAL_CUES, skipCues, STAY_CUES } from './timing.js';

const SKIP_KEYS = new Set(['Escape', 'Enter', ' ']);

// Exit sits in the utility cluster wherever the machine can open the prompt.
export const exitShown = (state) => state.name === 'EXIT_PROMPT' || accepts(state, 'EXIT');

export function createExitScene({
  experience, timeline, clock, stage, sound, settings, announce = () => {}, reduced = () => false,
  mount = mountExitDialog, input = globalThis, takes = createTakes(),
}) {
  let dialog = null;
  let leaving = null; // 'running' | 'fading' while Leave runs
  let dialFocused = false; // Redial has already moved focus to the dial

  const send = (type) => experience.send({ type });
  // A spoken line plays its slot's next take, its words the caption.
  function fresh(cue) {
    if (!cue.data?.caption || !EXIT_LINES.includes(cue.id)) return cue;
    const take = takes.next(cue.id);
    return { ...cue, data: { ...cue.data, caption: take.text ?? cue.data.caption, voice: take.id } };
  }
  function run(cues) {
    timeline.play(cues.map(fresh), { now: clock.now() });
    clock.add((t) => timeline.update(t));
  }

  // A spoken line: voice, one announcement, and its words once, in the
  // caption line. With sound off the caption is how the line reaches the
  // player, so it shows even with captions off (muted too).
  function speak(cue) {
    const text = cue.data.caption;
    sound.play(cue.data.voice ?? cue.id);
    announce(text);
    if (settings.values.captions || !settings.soundOn) stage.line(text, cue.data.duration);
  }

  function skip(event) {
    if (leaving !== 'running' || event.repeat) return;
    if (event.type === 'keydown' && !SKIP_KEYS.has(event.key)) return;
    leaving = 'fading';
    run(skipCues(reduced()));
  }
  const SKIP_ON = ['pointerdown', 'keydown'];
  const arm = () => SKIP_ON.forEach((type) => input.addEventListener(type, skip, true));
  const disarm = () => SKIP_ON.forEach((type) => input.removeEventListener(type, skip, true));

  function onChoice(kind) {
    if (kind === 'STAY') {
      send('STAY');
      run(STAY_CUES);
    } else if (kind === 'BACK') {
      send('BACK');
    } else if (kind === 'REDIAL') {
      run(REDIAL_CUES);
    } else if (kind === 'LEAVE') {
      leaving = 'running';
      run(leaveCues(reduced()));
    }
  }

  function onClosed(kind) {
    dialog = null;
    if (kind === 'LEAVE') stage.holdFocus();
    // A close slower than the camera hands focus to the dial, never back.
    else if (kind === 'REDIAL' && dialFocused) stage.dialReady();
    else stage.focusOpener();
  }

  const off = [
    ...['OP_STAY_01', 'OP_REDIAL_01', 'OP_LEAVE_01'].map((id) => timeline.on(id, speak)),
    timeline.on('EXIT_DUST', () => stage.dust()),
    timeline.on('EXIT_REDIAL', () => {
      send('REDIAL');
      stage.toDial();
    }),
    timeline.on('EXIT_DIAL_READY', () => {
      dialFocused = true;
      stage.dialReady();
    }),
    // Armed on the first frame, so the click that chose Leave never skips it.
    timeline.on('EXIT_ARM_SKIP', arm),
    timeline.on('SFX_HANGUP_01', (cue) => {
      stage.hangUp();
      sound.play(cue.id);
    }),
    timeline.on('SFX_DISCONNECT_01', (cue) => sound.play(cue.id)),
    timeline.on('EXIT_LIGHTS', () => stage.lightsOut()),
    timeline.on('EXIT_LIGHTS_NOW', (cue) => stage.lightsOutNow(cue.data.duration)),
    // One soft ring, only with sound on; its caption only with captions on.
    timeline.on('SFX_RING_FINAL_01', (cue) => {
      if (!settings.soundOn) return;
      sound.play(cue.id);
      if (settings.values.captions) stage.line(cue.data.caption, cue.data.duration);
    }),
    timeline.on('EXIT_FADE', (cue) => {
      leaving = 'fading';
      stage.fade(cue.data.duration);
    }),
    timeline.on('EXIT_LEAVE', () => {
      leaving = null;
      disarm();
      send('LEAVE');
      stage.entrance();
    }),
  ];

  // Escape on the board with no dialog open asks to leave. The key is
  // taken: the dialog opens inside this keydown, and the browser's own
  // Escape would otherwise cancel it at once.
  function onKey(e) {
    if (e.key === 'Escape' && !dialog && experience.state.name === 'YEAR_BOARD' && open()) e.preventDefault?.();
  }
  input.addEventListener('keydown', onKey);

  // Whatever opened the prompt (Exit, Escape, the browser's Back on the
  // board), the dialog follows the machine into EXIT_PROMPT.
  off.push(experience.subscribe((next, previous) => {
    if (next.name !== 'EXIT_PROMPT' || previous.name === 'EXIT_PROMPT' || dialog) return;
    dialFocused = false;
    const year = next.returnTo === 'YEAR_BOARD' ? next.year : null;
    dialog = mount({ year, onChoice, onClosed, preference: { reduced: reduced() } });
  }));

  function open() {
    if (dialog || leaving || !accepts(experience.state, 'EXIT')) return false;
    return send('EXIT');
  }

  return {
    open,
    get dialog() {
      return dialog;
    },
    get leaving() {
      return leaving;
    },
    dispose() {
      off.forEach((fn) => fn());
      disarm();
      input.removeEventListener('keydown', onKey);
      timeline.cancel();
      sound.stop();
    },
  };
}
