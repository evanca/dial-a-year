import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createDialMechanism, createDialSession, holeAngle, HOLE_RING_RADIUS, AUTO_SUBMIT_MS, REACTION_MS,
} from '../../src/dial/index.js';

// A real dial mechanism and session, with a fake clock driving both the
// wheel and the timers, and a view that records what the user would see.
function setup() {
  let time = 0;
  let timers = [];
  let nextId = 1;
  const seen = { line: null, status: null, buffer: '', results: [] };
  let session;
  const mechanism = createDialMechanism({ onDigit: (d) => session.digit(d) });
  session = createDialSession({
    mechanism,
    now: () => time,
    timers: {
      set: (fn, ms) => (timers.push({ id: nextId, at: time + ms, fn }), nextId++),
      clear: (id) => (timers = timers.filter((t) => t.id !== id)),
    },
    view: {
      line: (cue) => (seen.line = cue),
      status: (cue) => (seen.status = cue),
      buffer: (digits) => (seen.buffer = digits),
      result: (result) => seen.results.push(result.kind),
    },
  });
  session.setActive(true);

  function advance(ms) {
    const end = time + ms;
    while (time < end) {
      time = Math.min(end, time + 16);
      mechanism.update(time);
      for (const t of timers.filter((t) => t.at <= time)) {
        timers = timers.filter((x) => x !== t);
        t.fn();
      }
    }
  }

  function keys(text) {
    for (const k of text) session.key(k);
  }

  function startDrag(index = 0) {
    if (!session.canDial()) return false;
    const a = holeAngle(index);
    return mechanism.press(Math.cos(a) * HOLE_RING_RADIUS, Math.sin(a) * HOLE_RING_RADIUS);
  }

  return { session, mechanism, seen, advance, keys, startDrag };
}

test('four digits are judged after a short pause', () => {
  const { seen, advance, keys } = setup();
  keys('1985');
  advance(5000);

  assert.equal(seen.buffer, '1985');
  assert.deepEqual(seen.results, ['valid']);
  assert.equal(seen.line, 'OP_VALID_01');
});

test('a rejected year clears after the reaction and the resting line returns', () => {
  const { seen, advance, keys } = setup();
  keys('1200');
  advance(5000);
  assert.equal(seen.line, 'OP_OLD_01');
  assert.equal(seen.status, 'TXT_RANGE_01');

  advance(REACTION_MS);

  assert.deepEqual([seen.buffer, seen.line, seen.status], ['', null, null]);
});

test('dialling during a rejection clears the old year at once and takes the new digit', () => {
  const { seen, advance, keys } = setup();
  keys('1200');
  advance(5000);

  keys('1');
  advance(1000);

  assert.equal(seen.buffer, '1');
  assert.equal(seen.status, null);
});

test('a drag that starts during a rejection also clears the old year', () => {
  const { seen, advance, keys, startDrag } = setup();
  keys('2050');
  advance(5500);

  assert.equal(startDrag(), true);
  assert.equal(seen.buffer, '');
});

test('a too-short entry is rebuked, then the line goes back to rest; the digits stay', () => {
  const { session, seen, advance, keys } = setup();
  keys('19');
  advance(2000);
  session.enter();
  assert.equal(seen.line, 'OP_DIGITS_01');

  advance(REACTION_MS);

  assert.deepEqual([seen.line, seen.buffer], [null, '19']);
});

test('hang up while keys are still dialling leaves the buffer empty', () => {
  const { session, seen, advance, keys } = setup();
  keys('1985');
  advance(300);

  session.hangUp();
  advance(5000);

  assert.equal(seen.buffer, '');
  assert.deepEqual(seen.results, []);
});

test('Delete while keys are still dialling drops only the newest digit', () => {
  const { session, seen, advance, keys } = setup();
  keys('198');
  advance(100);

  session.backspace();
  advance(5000);

  assert.equal(seen.buffer, '19');
});

test('Delete with nothing on its way removes the last buffered digit', () => {
  const { session, seen, advance, keys } = setup();
  keys('19');
  advance(3000);

  session.backspace();

  assert.equal(seen.buffer, '1');
});

test('with three digits in, a key during a live drag is refused instead of overfilling', () => {
  const { session, seen, advance, keys, startDrag } = setup();
  keys('198');
  advance(4000);
  startDrag(4);

  assert.equal(session.key('7'), false);
  assert.equal(seen.status, 'TXT_INPUT_01');
});

test('a typed year replaces digits still in flight; no late digit sneaks in', () => {
  const { session, seen, advance, keys } = setup();
  keys('20');
  advance(100);

  session.typed('1985');
  advance(5000);

  assert.equal(seen.buffer, '1985');
  assert.deepEqual(seen.results, ['valid']);
});

test('a malformed typed entry shows "Enter four digits." and judges nothing', () => {
  const { session, seen } = setup();
  session.typed('19x5');

  assert.equal(seen.status, 'TXT_INPUT_01');
  assert.deepEqual(seen.results, []);
});

test('Enter waits until no digit is still on its way', () => {
  const { session, seen, advance, keys } = setup();
  keys('19');
  advance(50);
  assert.equal(session.enter(), false);

  advance(3000);
  assert.equal(session.enter(), true);
  assert.deepEqual(seen.results, ['too-short']);
});

test('leaving the dial during the pause, then coming back, still judges the year', () => {
  const { session, seen, advance, keys } = setup();
  keys('1985');
  advance(4600);
  session.setActive(false);
  advance(5000);
  assert.deepEqual(seen.results, []);

  session.setActive(true);
  advance(AUTO_SUBMIT_MS);

  assert.deepEqual(seen.results, ['valid']);
});

test('a year kept after "No, I\'m scared." stays on show, is not re-judged, and the first new digit clears it', () => {
  const { session, seen, advance, keys } = setup();
  keys('1985');
  advance(5000);
  assert.deepEqual(seen.results, ['valid']);
  session.setActive(false);
  session.keep();
  assert.equal(seen.line, null, 'the resting line is back');
  session.setActive(true);
  advance(3000);
  assert.deepEqual(seen.results, ['valid'], 'arriving back does not call again');
  assert.equal(seen.buffer, '1985');

  keys('2');
  advance(3000);
  assert.equal(seen.buffer, '2');
});

test('Enter on a kept year calls it again', () => {
  const { session, seen, advance, keys } = setup();
  keys('1985');
  advance(5000);
  session.keep();
  assert.equal(session.enter(), true);
  assert.deepEqual(seen.results, ['valid', 'valid']);
});

test('a drag released after leaving the dial never counts', () => {
  const { session, mechanism, seen, advance, startDrag } = setup();
  startDrag(0);
  session.setActive(false);
  mechanism.release(0);
  advance(3000);

  assert.equal(seen.buffer, '');
});
