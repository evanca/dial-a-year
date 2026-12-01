import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STATES, initialState, transition, accepts, sharedYear } from '../../src/experience/machine.js';
import { judgeYear } from '../../src/dial/year.js';

const run = (events, start = initialState()) => events.reduce((s, e) => transition(s, typeof e === 'string' ? { type: e } : e), start);
const dial = (text) => ({ type: 'YEAR_JUDGED', result: judgeYear(text) });
const atPhone = () => run(['ENTER', 'DONE', 'DONE', 'DONE', 'YES']);
const atBoard = () => run([dial('1985'), 'CALL', 'ANSWERED', 'CHOSEN', 'DONE', 'DONE', 'LOADED'], atPhone());

// Every arrow in the scene graph, as [from, event, to].
const GRAPH = [
  ['ENTRY', 'ENTER', 'ROOM_ENTERING'],
  ['ROOM_ENTERING', 'DONE', 'ROOM_REVEAL'],
  ['ROOM_REVEAL', 'DONE', 'WORDS_APPEARING'],
  ['WORDS_APPEARING', 'DONE', 'DARE_PROMPT'],
  ['DARE_PROMPT', 'NO', 'COWARD_RESPONSE'],
  ['DARE_PROMPT', 'YES', 'PHONE_READY'],
  ['COWARD_RESPONSE', 'LEAVE', 'ENTRY'],
  ['COWARD_RESPONSE', 'RETRY', 'DARE_PROMPT'],
  ['COWARD_RESPONSE', 'YES', 'PHONE_READY'],
  ['PHONE_READY', 'WHEEL_MOVING', 'DIAL_RETURNING'],
  ['DIAL_RETURNING', 'WHEEL_RESTING', 'PHONE_READY'],
  ['YEAR_REJECTION', 'DONE', 'PHONE_READY'],
  ['FINAL_WARNING', 'SCARED', 'PHONE_READY'],
  ['FINAL_WARNING', 'CALL', 'CALL_CONNECTING'],
  ['CALL_CONNECTING', 'ANSWERED', 'CALLER_PROMPT'],
  ['CALLER_PROMPT', 'WRONG', 'WRONG_NUMBER'],
  ['CALLER_PROMPT', 'CHOSEN', 'CHOSEN_CONFIRMED'],
  ['WRONG_NUMBER', 'DONE', 'PHONE_READY'],
  ['CHOSEN_CONFIRMED', 'DONE', 'TIME_TUNNEL'],
  ['TIME_TUNNEL', 'DONE', 'YEAR_BOARD_LOADING'],
  ['YEAR_BOARD_LOADING', 'LOADED', 'YEAR_BOARD'],
  ['YEAR_BOARD_LOADING', 'FAILED', 'RECOVERABLE_ERROR'],
  ['YEAR_BOARD', 'SHARE', 'SHARE_PROMPT'],
  ['YEAR_BOARD', 'EXIT', 'EXIT_PROMPT'],
  ['EXIT_PROMPT', 'LEAVE', 'ENTRY'],
  ['EXIT_PROMPT', 'REDIAL', 'PHONE_READY'],
  ['SHARED_ENTRY', 'ENTER_YEAR', 'TIME_TUNNEL'],
  ['SHARED_ENTRY', 'EXPLORE', 'ROOM_ENTERING'],
  ['RECOVERABLE_ERROR', 'RETRY', 'YEAR_BOARD_LOADING'],
];

test('every arrow in the scene graph is a transition', () => {
  for (const [from, type, to] of GRAPH) {
    const next = transition({ ...initialState(), name: from, year: 1985, returnTo: 'YEAR_BOARD' }, { type });
    assert.equal(next.name, to, `${from} --${type}--> expected ${to}, got ${next.name}`);
  }
});

test('every state can be reached from the entrance or a shared link', () => {
  const reached = new Set(['ENTRY', 'SHARED_ENTRY']);
  const types = [...new Set(GRAPH.map(([, t]) => t)), 'SKIP', 'BACK', 'CLOSE', 'STAY', 'YEAR_JUDGED', 'OPEN'];
  let grew = true;
  while (grew) {
    grew = false;
    for (const name of [...reached]) {
      const s = { ...initialState(), name, year: 1985, returnTo: 'YEAR_BOARD' };
      const events = types.flatMap((type) =>
        type === 'YEAR_JUDGED' ? [dial('1985'), dial('1939')] : [{ type, artifact: 'music', exists: true }]);
      for (const e of events) {
        const n = transition(s, e).name;
        if (!reached.has(n)) reached.add(n), (grew = true);
      }
    }
  }
  assert.deepEqual([...reached].sort(), [...STATES].sort());
});

test('events a state does not list are refused and change nothing', () => {
  const entry = initialState();
  assert.equal(transition(entry, { type: 'CALL' }), entry);
  const phone = atPhone();
  assert.equal(transition(phone, { type: 'LOADED' }), phone);
  assert.equal(transition(phone, { type: 'ENTER_YEAR' }), phone, 'no shortcut into the tunnel from the phone');
  assert.equal(transition(phone, undefined), phone);
});

test('each dialled outcome goes where the S03 table says', () => {
  const phone = atPhone();
  assert.equal(transition(phone, dial('1985')).name, 'FINAL_WARNING');
  assert.equal(transition(phone, dial('1985')).year, 1985);
  for (const [text, kind] of [['19', 'too-short'], ['1939', 'too-old'], ['2026', 'current'], ['2099', 'future']]) {
    const next = transition(phone, dial(text));
    assert.equal(next.name, 'YEAR_REJECTION');
    assert.equal(next.rejection, kind);
    assert.equal(next.year, null, 'a rejected year never becomes the selected year');
  }
  assert.equal(transition(phone, dial('19a5')), phone, 'malformed typing stays on the phone');
});

test('a year is judged only while the wheel is at rest', () => {
  const turning = transition(atPhone(), { type: 'WHEEL_MOVING' });
  assert.equal(transition(turning, dial('1985')), turning);
  const rested = transition(turning, { type: 'WHEEL_RESTING' });
  assert.equal(transition(rested, dial('1985')).name, 'FINAL_WARNING');
});

test('dialling again during a rejection goes straight back to the wheel', () => {
  const rejected = transition(atPhone(), dial('2099'));
  const next = transition(rejected, { type: 'WHEEL_MOVING' });
  assert.equal(next.name, 'DIAL_RETURNING');
  assert.equal(next.rejection, null);
});

test('the tunnel is only reached by being chosen or through a shared link', () => {
  const sources = new Set();
  for (const name of STATES) {
    for (const type of ['DONE', 'SKIP', 'CHOSEN', 'ENTER_YEAR', 'CALL', 'ANSWERED', 'YES', 'BACK']) {
      if (name === 'TIME_TUNNEL') continue;
      if (transition({ ...initialState(), name, year: 1985 }, { type }).name === 'TIME_TUNNEL') sources.add(name);
    }
  }
  assert.deepEqual([...sources].sort(), ['CHOSEN_CONFIRMED', 'SHARED_ENTRY']);
});

test('the board needs a loaded capsule, and an artifact must exist to open', () => {
  const loading = run([dial('1985'), 'CALL', 'ANSWERED', 'CHOSEN', 'DONE', 'DONE'], atPhone());
  assert.equal(loading.name, 'YEAR_BOARD_LOADING');
  assert.equal(transition(loading, { type: 'OPEN', artifact: 'music', exists: true }), loading);
  const board = atBoard();
  assert.equal(transition(board, { type: 'OPEN', artifact: 'music', exists: false }), board);
  const open = transition(board, { type: 'OPEN', artifact: 'music', exists: true });
  assert.equal(open.name, 'ARTIFACT_OPEN');
  assert.equal(open.artifact, 'music');
  assert.equal(transition(open, { type: 'CLOSE' }).artifact, null);
});

test('Skip works on every intro beat, the call setup, the chosen beat and the tunnel', () => {
  for (const name of ['ROOM_ENTERING', 'ROOM_REVEAL', 'WORDS_APPEARING']) {
    assert.equal(transition({ ...initialState(), name }, { type: 'SKIP' }).name, 'DARE_PROMPT');
  }
  for (const [name, to] of [['CALL_CONNECTING', 'CALLER_PROMPT'], ['CHOSEN_CONFIRMED', 'TIME_TUNNEL'], ['TIME_TUNNEL', 'YEAR_BOARD_LOADING']]) {
    assert.ok(accepts({ name }, 'SKIP'), `${name} accepts Skip`);
    assert.equal(transition({ ...initialState(), name, year: 1985 }, { type: 'SKIP' }).name, to);
  }
});

test('Back dismisses every dialog and menu without losing the year', () => {
  const board = atBoard();
  for (const [via, back] of [['SHARE', 'YEAR_BOARD'], ['EXIT', 'YEAR_BOARD']]) {
    const dialog = transition(board, { type: via });
    const after = transition(dialog, { type: 'BACK' });
    assert.equal(after.name, back);
    assert.equal(after.year, 1985);
  }
  const open = transition(board, { type: 'OPEN', artifact: 'news', exists: true });
  assert.equal(transition(open, { type: 'BACK' }).year, 1985);
  const warning = transition(atPhone(), dial('1985'));
  const backed = transition(warning, { type: 'BACK' });
  assert.equal(backed.name, 'PHONE_READY');
  assert.equal(backed.year, 1985, 'the dial keeps the year as a prefill');
  for (const name of ['FINAL_WARNING', 'ARTIFACT_OPEN', 'SHARE_PROMPT', 'EXIT_PROMPT', 'RECOVERABLE_ERROR', 'COWARD_RESPONSE']) {
    assert.ok(accepts({ name }, 'BACK'), `${name} accepts Back`);
  }
});

test('the exit prompt returns to where it was opened', () => {
  const fromPhone = transition(atPhone(), { type: 'EXIT' });
  assert.equal(transition(fromPhone, { type: 'STAY' }).name, 'PHONE_READY');
  const fromBoard = transition(atBoard(), { type: 'EXIT' });
  assert.equal(transition(fromBoard, { type: 'STAY' }).name, 'YEAR_BOARD');
  const redial = transition(fromBoard, { type: 'REDIAL' });
  assert.equal(redial.name, 'PHONE_READY');
  assert.equal(redial.year, null, 'dial again starts from an empty buffer');
  assert.deepEqual(transition(fromBoard, { type: 'LEAVE' }), initialState());
});

test('a valid ?year= starts at the shared entry; anything else starts at the entrance', () => {
  const shared = initialState({ yearParam: '1985' });
  assert.equal(shared.name, 'SHARED_ENTRY');
  assert.equal(shared.year, 1985);
  for (const bad of ['1939', '2026', '2099', '85', '19850', 'abcd', '', undefined, null]) {
    assert.equal(initialState({ yearParam: bad }).name, 'ENTRY', `?year=${bad}`);
  }
  assert.equal(sharedYear(' 1999 '), 1999);
  const explore = transition(shared, { type: 'EXPLORE' });
  assert.equal(explore.name, 'ROOM_ENTERING');
  assert.equal(explore.year, 1985, 'exploring keeps the shared year as the dial prefill');
  const tunnel = transition(shared, { type: 'ENTER_YEAR' });
  assert.equal(tunnel.shortcut, true);
});

test('a failed capsule can be retried or abandoned for the phone', () => {
  const failed = transition(run([dial('1985'), 'CALL', 'ANSWERED', 'CHOSEN', 'DONE', 'DONE'], atPhone()), { type: 'FAILED' });
  assert.equal(failed.name, 'RECOVERABLE_ERROR');
  assert.equal(transition(failed, { type: 'RETRY' }).name, 'YEAR_BOARD_LOADING');
  assert.equal(transition(failed, { type: 'RETRY' }).year, 1985);
  assert.equal(transition(failed, { type: 'BACK' }).name, 'PHONE_READY');
});

test('a wrong-number hang-up clears the year', () => {
  const wrong = run([dial('1985'), 'CALL', 'ANSWERED', 'WRONG'], atPhone());
  const next = transition(wrong, { type: 'DONE' });
  assert.equal(next.name, 'PHONE_READY');
  assert.equal(next.year, null);
});
