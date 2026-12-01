// The PhoneCallDirector: S04's final warning and S05's call as one scene.
// It follows the experience machine from FINAL_WARNING
// to TIME_TUNNEL, runs each beat on its own cue timeline, so
// receiver, rings, voice and words fire together, and sends each choice to
// the machine. Only answers the machine accepts do anything.
//
// `stage` is what the page does around the call:
//   still()               2400 ms into S04: the room goes still, camera to the phone
//   toDial({ keep })      back to S03; keep the judged year, or clear it
//   status(text | null)   the TXT_CONNECT_01 status line
//   react(name)           a room reaction: tremble, call, liftNow, ring, slam, stretch
//   toReceiver({ skip })  camera to the floating receiver (skip: at once)
//   handOff(year)         chosen: on to the tunnel (S06)
// `sound` is src/call/sound.js; `lines` is src/call/lines.js; `asked` counts
// the session's questions (asked.js), so a repeat call gets OP_REPEAT_01;
// `takes` (src/audio/takes.js) picks each line's recording, so a later call
// hears other lines.
import { createTakes } from '../audio/takes.js';
import { CHOSEN_TAKES, repeatPool, VOICE_POOLS } from '../audio/voice-cues.js';
import { createAskedCount } from './asked.js';
import { COPY } from './copy.js';
import { mountCallCard } from './dialog.js';
import { mountCallControls } from './controls.js';
import { CALL_STATES, getEscapeTarget, getSkipTarget } from './script.js';
import {
  BACK_CUES, CHOSEN_LINES, chosenCues, CONNECT_CUES, continueCues, QUESTION_CUES, SCARED_CUES, WARNING_CUES, withTake,
  WRONG_CUES, GUARD_MS,
} from './timing.js';

const CALL = new Set(CALL_STATES);

export function createCallScene({
  experience, timeline, clock, stage, sound, lines, reduced = () => false,
  mount = mountCallCard, mountControls = mountCallControls, input = globalThis, lend = [],
  asked = createAskedCount(),
  takes = createTakes(),
}) {
  const controls = mountControls({ onSkip: () => skip() });
  let card = null;
  let skipped = null; // the state that has used its one Skip
  let entry = 0; // counts state changes, so a wait from an earlier beat never acts
  let movedOn = false;
  let closedAt = -Infinity; // when a card last closed

  const send = (type) => experience.send({ type });
  // A spoken slot with takes plays its next one; OP_VALID_01 repeats the
  // take S03 just showed (src/scene/main.js). The whisper
  // (`line`) has its line already, and no voice.
  function fresh(cue) {
    if (!cue.data?.text || cue.data.voice || 'line' in cue.data || !VOICE_POOLS[cue.id]) return cue;
    return withTake(cue, cue.id === 'OP_VALID_01' ? takes.last(cue.id) : takes.next(cue.id));
  }
  function run(cues) {
    timeline.play(cues.map(fresh), { now: clock.now() });
    clock.add((t) => timeline.update(t));
  }

  function open(kind, extra = {}) {
    card = mount({ kind, onChoice, reduced: reduced(), now: clock.now, lend, ...extra });
  }
  function onChoice(choice) {
    const done = card;
    card = null;
    closedAt = clock.now();
    // A closed modal hands focus back to what had it before; the beat's
    // own control takes it again, so focus never drops to <body>.
    done?.close(() => card || controls.focus());
    sound.stopLine();
    send(choice);
  }

  // One Skip per state, so a held key or a double press skips one beat.
  // Skip and Escape send what src/call/script.js maps for the state.
  function skip(mapping = getSkipTarget(experience.state.name)) {
    const { name } = experience.state;
    if (!mapping || card || skipped === name) return;
    skipped = name;
    if (!send(mapping.event)) skipped = null;
  }
  // The chosen lines move on by themselves: the stretch, then the
  // tunnel. Once per entry, and only while the call is still there.
  function moveOn(mine = entry) {
    if (mine !== entry || movedOn || experience.state.name !== 'CHOSEN_CONFIRMED') return;
    movedOn = true;
    run(continueCues(reduced()));
  }
  // The chuckle: on at once when it has ended (sound on) and the caption on
  // screen has had its hold (sound off, or captions on), whichever is later.
  function chuckle(cue) {
    const heard = sound.sting(cue.id);
    lines.sound(cue);
    const mine = entry;
    Promise.all([heard?.ended, lines.read()]).then(() => moveOn(mine));
  }

  function speak(cue) {
    lines.operator(cue);
    sound.voice(cue.data?.voice ?? cue.id);
  }
  function effect(cue) {
    sound.effect(cue.id, { cut: cue.data?.cut ?? null });
  }
  function enableQuestion() {
    if (card?.enabled === false) card.enable();
  }

  const enter = {
    FINAL_WARNING: () => run(WARNING_CUES),
    PHONE_READY(state, event) {
      // Back to the dial: the room's ambience comes back up.
      sound.still(false);
      sound.nearSilence(false);
      lines.clear();
      controls.hideSkip();
      if (event?.type === 'SCARED') run(SCARED_CUES);
      else if (event?.type === 'BACK') run(BACK_CUES);
      else {
        // From the wrong number: the line is dead and the year is gone.
        timeline.cancel();
        stage.toDial({ keep: false });
      }
    },
    CALL_CONNECTING() {
      run(CONNECT_CUES);
      controls.showSkip({ focus: true });
    },
    CALLER_PROMPT(state, event) {
      controls.hideSkip();
      if (event?.type === 'SKIP') {
        // The receiver goes straight to its floating rest; rings and tone stop.
        sound.stopEffects();
        lines.clear();
        stage.status(null);
        stage.react('liftNow');
        stage.toReceiver({ skip: true });
      }
      // The line is open and listening: the hush holds (a Skip starts it).
      sound.nearSilence(true);
      // The return caller's line is by call number: amused, busy, tired.
      const call = asked.next();
      const slot = call > 1 ? 'OP_REPEAT_01' : 'OP_CALL_01';
      const take = call > 1 ? takes.next(slot, repeatPool(call)) : takes.next(slot);
      open('question', { title: take.text ?? COPY[slot] });
      run(QUESTION_CUES);
      // The question is the card's title, so it is neither in the air nor
      // announced: the dialog itself announces it.
      sound.voice(take.id)?.ended.then(enableQuestion);
    },
    // Until its card shows, Skip (as Escape) is the way back to the dial.
    WRONG_NUMBER() {
      run(WRONG_CUES);
      controls.showSkip({ focus: true });
    },
    // Skip keeps focus through the lines and the stretch, until the
    // tunnel's Skip Travel takes it.
    CHOSEN_CONFIRMED() {
      movedOn = false;
      // The first chosen call says three lines; a later one says one, the
      // least recently heard. The TV's whisper line rotates through its pool.
      const first = takes.memory.latest(CHOSEN_TAKES) === null;
      const said = CHOSEN_LINES.slice(0, first ? 3 : 1).map((id) => ({ id, take: takes.next(id) }));
      run(chosenCues({ lines: said, whisper: { take: takes.next('WHISPER_01') } }));
      controls.showSkip({ focus: true });
    },
    TIME_TUNNEL(state) {
      timeline.cancel();
      sound.stop();
      lines.clear();
      // No call card outlives the call, whatever moved the machine on.
      card?.close();
      card = null;
      controls.hideSkip();
      stage.handOff(state.year);
    },
  };

  const off = [
    experience.subscribe((next, previous, event) => {
      if (next.name === previous.name) return;
      entry++;
      // Only the call's own ways in: S03's judged year, and its own exits.
      if (!CALL.has(next.name) && !CALL.has(previous.name)) return;
      if (next.name === 'TIME_TUNNEL' && previous.name !== 'CHOSEN_CONFIRMED') return;
      skipped = null;
      enter[next.name]?.(next, event);
    }),
    timeline.on('OP_VALID_01', speak),
    // The room goes still and its ambience dips (held through the rings).
    timeline.on('CALL_STILL', () => {
      stage.still();
      sound.still(true);
      sound.effect('SFX_HEARTBEAT_01', { loop: true });
    }),
    timeline.on('CALL_WARNING_OPEN', () => open('warning', { year: experience.state.year })),
    timeline.on('OP_ABORT_01', speak),
    timeline.on('CALL_TO_DIAL', () => {
      sound.stopEffects();
      stage.toDial({ keep: true });
    }),
    timeline.on('CALL_CONNECTING', (cue) => {
      sound.stopEffects();
      lines.announce(cue.data.text);
      stage.status(cue.data.text);
      stage.react('tremble');
    }),
    // Not a file: the room hushes before the Operator answers.
    timeline.on('SFX_PRE_SILENCE_01', () => sound.nearSilence(true)),
    ...['SFX_LINE_CONNECT_01', 'SFX_RECEIVER_LIFT_01', 'SFX_DIAL_TONE_01', 'SFX_STATIC_ENTRY_01',
      'SFX_PICKUP_CLICK_01', 'SFX_SECOND_VOICE_01', 'music/decision_low_tension', 'amb/phone_line_hiss',
      'amb/phone_line_distant_buzz', 'music/caller_strange_waltz_reverse', 'sfx/phone_cord_tension'].map((id) => timeline.on(id, effect)),
    // The line goes dead: its hiss and hum stop with the click.
    timeline.on('SFX_DISCONNECT_01', (cue) => {
      sound.stopEffects();
      effect(cue);
    }),
    timeline.on('CALL_LIFT', () => {
      stage.react('call');
      stage.toReceiver({ skip: false });
    }),
    timeline.on('SFX_RING_01', (cue) => {
      effect(cue);
      stage.react('ring');
      lines.sound(cue);
    }),
    timeline.on('CALL_CONNECTED', () => stage.status(null)),
    timeline.on('CALL_ANSWERED', () => send('ANSWERED')),
    // With no voice playing, the buttons wake after 3200 ms; never later than the cap.
    timeline.on('CALL_QUESTION_MUTED', () => {
      if (!sound.speaking) enableQuestion();
    }),
    timeline.on('CALL_QUESTION_READY', enableQuestion),
    timeline.on('OP_WRONG_01', speak),
    timeline.on('CALL_SLAM', () => stage.react('slam')),
    timeline.on('CALL_WRONG_OPEN', () => {
      sound.nearSilence(false);
      controls.hideSkip();
      open('wrong');
    }),
    ...['OP_CHOSEN_01', 'OP_CHOSEN_02', 'OP_CHOSEN_03'].map((id) => timeline.on(id, speak)),
    // Text on the TV only: the whisper has no voice.
    timeline.on('WHISPER_01', (cue) => lines.whisper(cue)),
    timeline.on('SFX_CHUCKLE_01', chuckle),
    timeline.on('CALL_MOVE_ON', () => moveOn()),
    timeline.on('CALL_STRETCH', () => stage.react('stretch')),
    timeline.on('CALL_HANDOFF', () => send('DONE')),
  ];

  // Escape with no card open. Taken in the capture phase, so the room's
  // own Escape (back to the room view) never sees it during the call; a key
  // meant for another dialog (Settings) is left alone.
  function onKey(e) {
    if (e.key !== 'Escape' || e.repeat || card || e.target?.closest?.('dialog')) return;
    // A second Escape right after a card closed is the same press, not a new skip.
    if (experience.state.name === 'WRONG_NUMBER' && clock.now() - closedAt < GUARD_MS) return;
    const mapping = getEscapeTarget(experience.state.name);
    if (!mapping) return;
    e.preventDefault();
    e.stopPropagation();
    skip(mapping);
  }
  input.addEventListener('keydown', onKey, true);

  return {
    get card() {
      return card;
    },
    controls,
    skip,
    dispose() {
      off.forEach((fn) => fn());
      input.removeEventListener('keydown', onKey, true);
      timeline.cancel();
      sound.stop();
      card?.close();
      card = null;
      controls.dispose();
    },
  };
}
