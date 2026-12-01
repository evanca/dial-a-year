import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createExperience } from '../../src/experience/controller.js';
import { createTimeline } from '../../src/motion/index.js';
import { COPY } from '../../src/exit/copy.js';
import { VOICE_TEXT } from '../../src/audio/voice-cues.js';
import { createLineMemory } from '../../src/audio/line-memory.js';
import { createTakes } from '../../src/audio/takes.js';
import { createExitScene, exitShown } from '../../src/exit/scene.js';

const FRAME = 16;

function fakeClock() {
  let t = 0;
  const fns = new Set();
  return {
    now: () => t,
    add: (fn) => fns.add(fn),
    // Runs frames until `to` ms.
    to(ms) {
      while (t < ms) {
        t = Math.min(ms, t + FRAME);
        for (const fn of [...fns]) if (!fn(t)) fns.delete(fn);
      }
    },
  };
}

function fakeInput() {
  const listeners = new Map();
  return {
    addEventListener: (type, fn) => listeners.set(type, [...(listeners.get(type) ?? []), fn]),
    removeEventListener: (type, fn) => listeners.set(type, (listeners.get(type) ?? []).filter((f) => f !== fn)),
    dispatch: (type, init = {}) => (listeners.get(type) ?? []).forEach((fn) => fn({ type, ...init })),
  };
}

const BOARD = [
  { type: 'YEAR_JUDGED', result: { kind: 'valid', year: 1985 } },
  ...['CALL', 'ANSWERED', 'CHOSEN', 'DONE', 'DONE', 'LOADED'].map((type) => ({ type })),
];

function setup({ soundOn = true, captions = true, reduced = false, board = false } = {}) {
  const clock = fakeClock();
  const input = fakeInput();
  const log = [];
  const at = (entry) => log.push(`${clock.now()} ${entry}`);
  const experience = createExperience();
  for (const type of ['ENTER', 'SKIP', 'YES']) experience.send({ type });
  if (board) BOARD.forEach((e) => experience.send(e));
  const stage = new Proxy({}, { get: (_, name) => (arg) => at(arg === undefined ? name : `${name}(${arg})`) });
  const sound = { play: (id) => at(`sound ${id}`), stop() {} };
  const settings = { values: { captions }, soundOn };
  let dialog = null;
  const mount = (props) => (dialog = { ...props });
  const scene = createExitScene({
    experience, timeline: createTimeline(), clock, stage, sound, settings, input, mount,
    announce: (text) => at(`announce ${text}`), reduced: () => reduced,
    takes: createTakes({ memory: createLineMemory({ storage: null }) }),
  });
  // A choice, then the dialog's fade-out (160 ms) before it reports closed.
  function choose(kind) {
    dialog.onChoice(kind);
    clock.to(clock.now() + 160);
    dialog.onClosed(kind);
  }
  return { clock, input, log, experience, scene, choose, get dialog() { return dialog; } };
}

test('phone: Exit opens the two-button variant; Keep Dialing stays with the Operator line', () => {
  const s = setup();
  assert.equal(exitShown(s.experience.state), true);
  assert.equal(s.scene.open(), true);
  assert.equal(s.experience.state.name, 'EXIT_PROMPT');
  assert.equal(s.dialog.year, null);
  assert.equal(s.scene.open(), false, 'one dialog at a time');
  s.choose('STAY');
  assert.equal(s.experience.state.name, 'PHONE_READY');
  s.clock.to(3000);
  assert.deepEqual(s.log, [
    '160 sound OP_STAY_02',
    `160 announce ${VOICE_TEXT.OP_STAY_02}`,
    `160 line(${VOICE_TEXT.OP_STAY_02})`,
    '160 focusOpener',
  ]);
});

test('Escape (BACK) returns like Stay, with no line', () => {
  const s = setup();
  s.scene.open();
  s.choose('BACK');
  s.clock.to(3000);
  assert.equal(s.experience.state.name, 'PHONE_READY');
  assert.deepEqual(s.log, ['160 focusOpener']);
});

test('board: Dial Another Year returns to S03 with no year and an empty buffer, then focuses the dial', () => {
  const s = setup({ board: true });
  s.scene.open();
  assert.equal(s.dialog.year, 1985);
  s.choose('REDIAL');
  assert.equal(s.experience.state.name, 'EXIT_PROMPT', 'nothing moves before the camera does');
  s.clock.to(900);
  assert.equal(s.experience.state.name, 'PHONE_READY');
  assert.equal(s.experience.state.year, null);
  s.clock.to(3000);
  assert.deepEqual(s.log.filter((l) => !l.includes('announce')), [
    '16 sound OP_REDIAL_02',
    `16 line(${VOICE_TEXT.OP_REDIAL_02})`,
    '160 focusOpener',
    '208 dust',
    '900 toDial',
    '2708 dialReady',
  ]);
});

test('a close slower than the camera never pulls focus back from the dial', () => {
  const s = setup({ board: true });
  s.scene.open();
  s.dialog.onChoice('REDIAL');
  s.clock.to(3000);
  s.dialog.onClosed('REDIAL');
  assert.equal(s.log.filter((l) => l.endsWith('dialReady')).length, 2, 'focus goes to the dial again, never to <body>');
  assert.ok(!s.log.some((l) => l.endsWith('focusOpener')));
});

test('Escape on the board with no dialog open asks to leave, and takes the key', () => {
  const s = setup({ board: true });
  let taken = 0;
  s.input.dispatch('keydown', { key: 'Escape', preventDefault: () => taken++ });
  assert.equal(s.experience.state.name, 'EXIT_PROMPT');
  assert.equal(s.dialog.year, 1985);
  assert.equal(taken, 1, "taken, so the browser's Escape cannot cancel the dialog it opened");
  s.input.dispatch('keydown', { key: 'Escape', preventDefault: () => taken++ });
  assert.equal(taken, 1, "with the dialog open, the key is the dialog's");
});

test("the browser's Back on the board opens the same dialog", () => {
  const s = setup({ board: true });
  s.experience.send({ type: 'BACK' });
  assert.equal(s.experience.state.name, 'EXIT_PROMPT');
  assert.equal(s.dialog.year, 1985);
  s.choose('BACK');
  assert.equal(s.experience.state.name, 'YEAR_BOARD');
});

test('Leave: hang up, lights out, one soft ring with its caption, fade, then S01', () => {
  const s = setup();
  s.scene.open();
  s.choose('LEAVE');
  s.clock.to(5000);
  assert.equal(s.experience.state.name, 'ENTRY');
  assert.deepEqual(s.log.filter((l) => !l.includes('announce')), [
    '16 sound OP_LEAVE_02',
    `16 line(${VOICE_TEXT.OP_LEAVE_02})`,
    '160 holdFocus',
    '400 hangUp',
    '400 sound SFX_HANGUP_01',
    '704 sound SFX_DISCONNECT_01',
    '912 lightsOut',
    '3200 sound SFX_RING_FINAL_01',
    `3200 line(${COPY.CAP_RING_01})`,
    '4000 fade(800)',
    '4800 entrance',
  ]);
  assert.equal(s.log.filter((l) => l.includes(`announce ${VOICE_TEXT.OP_LEAVE_02}`)).length, 1);
});

test('muted: no ring and no ring caption; the line still shows', () => {
  const s = setup({ soundOn: false });
  s.scene.open();
  s.choose('LEAVE');
  s.clock.to(5000);
  assert.ok(!s.log.some((l) => l.includes('SFX_RING_FINAL_01') || l.includes(COPY.CAP_RING_01)));
  assert.ok(s.log.includes(`16 line(${VOICE_TEXT.OP_LEAVE_02})`));
});

test('captions off with sound on: the ring sounds, nothing is captioned', () => {
  const s = setup({ captions: false });
  s.scene.open();
  s.choose('LEAVE');
  s.clock.to(5000);
  assert.ok(s.log.includes('3200 sound SFX_RING_FINAL_01'));
  assert.ok(!s.log.some((l) => l.includes('line(')));
});

test('a key during Leave skips to the fade; the click that chose Leave does not', () => {
  const s = setup({ reduced: true });
  s.scene.open();
  s.dialog.onChoice('LEAVE');
  s.input.dispatch('pointerdown');
  s.clock.to(160);
  s.dialog.onClosed('LEAVE');
  s.clock.to(1500);
  s.input.dispatch('keydown', { key: 'a' });
  assert.equal(s.scene.leaving, 'running', 'only Escape, Enter and Space skip');
  s.input.dispatch('keydown', { key: 'Enter' });
  s.input.dispatch('keydown', { key: 'Enter' });
  s.clock.to(4000);
  assert.equal(s.experience.state.name, 'ENTRY');
  const after = s.log.filter((l) => Number(l.split(' ')[0]) >= 1500);
  assert.deepEqual(after, ['1516 lightsOutNow(300)', '1804 fade(400)', '2204 entrance']);
});

test('Exit is not offered where the machine has no exit', () => {
  const s = setup();
  s.experience.send({ type: 'YEAR_JUDGED', result: { kind: 'valid', year: 1985 } });
  assert.equal(exitShown(s.experience.state), false);
  assert.equal(s.scene.open(), false);
});
