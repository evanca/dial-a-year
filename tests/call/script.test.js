import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CALL_STATES, getSkipTarget, getEscapeTarget } from '../../src/call/script.js';
import { transition } from '../../src/experience/machine.js';

// The Skip and Escape table, row by row: [state, Skip, Escape].
const TABLE = [
  ['FINAL_WARNING', null, ['BACK', 'PHONE_READY']],
  ['CALL_CONNECTING', ['SKIP', 'CALLER_PROMPT'], ['SKIP', 'CALLER_PROMPT']],
  ['CALLER_PROMPT', null, ['WRONG', 'WRONG_NUMBER']],
  ['WRONG_NUMBER', ['SKIP', 'PHONE_READY'], ['SKIP', 'PHONE_READY']],
  ['CHOSEN_CONFIRMED', ['SKIP', 'TIME_TUNNEL'], ['SKIP', 'TIME_TUNNEL']],
];
const pair = (m) => (m ? { event: m[0], target: m[1] } : null);

test('the call states are the five call states, in story order', () => {
  assert.deepEqual(CALL_STATES, TABLE.map(([state]) => state));
});

for (const [state, skip, escape] of TABLE) {
  test(`${state}: Skip ${skip?.[0] ?? 'none'}, Escape ${escape[0]}`, () => {
    assert.deepEqual(getSkipTarget(state), pair(skip));
    assert.deepEqual(getEscapeTarget(state), pair(escape));
  });
}

test('every target is where the experience machine goes on that event', () => {
  for (const state of CALL_STATES) {
    for (const mapping of [getSkipTarget(state), getEscapeTarget(state)]) {
      if (!mapping) continue;
      const next = transition({ name: state, year: 1985 }, { type: mapping.event });
      assert.equal(next.name, mapping.target, `${state} ${mapping.event}`);
    }
  }
});

test('outside the call there is no Skip and no Escape', () => {
  for (const state of ['PHONE_READY', 'TIME_TUNNEL', 'ROOM_ENTERING', '', undefined, 'toString', '__proto__']) {
    assert.equal(getSkipTarget(state), null, String(state));
    assert.equal(getEscapeTarget(state), null, String(state));
  }
});
