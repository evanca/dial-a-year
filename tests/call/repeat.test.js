import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASKED_KEY, createAskedCount } from '../../src/call/asked.js';
import { COPY } from '../../src/call/copy.js';
import { VOICE_TEXT } from '../../src/audio/voice-cues.js';
import { byId } from '../share/fake-dom.js';
import { toQuestion } from './harness.js';

// A sessionStorage stand-in; `broken` throws on every call, as a blocked one does.
function store({ broken = false } = {}) {
  const map = new Map();
  const guard = () => {
    if (broken) throw new DOMException('blocked', 'SecurityError');
  };
  return {
    map,
    getItem: (k) => (guard(), map.get(k) ?? null),
    setItem: (k, v) => (guard(), map.set(k, String(v))),
  };
}

const question = (t) => t.sound.log.filter(([k]) => k === 'voice').map(([, id]) => id).at(-1);
const title = (t) => byId(t.scene.card.node, t.scene.card.node.getAttribute('aria-labelledby')).textContent;

test('the repeat-call line survives a reload: the count is in sessionStorage', () => {
  const storage = store();
  const first = toQuestion({ storage });
  assert.equal(question(first), 'OP_CALL_01');
  assert.equal(storage.map.get(ASKED_KEY), '1');
  // A reload: a new page, a new scene, the same session.
  const again = toQuestion({ storage });
  assert.equal(question(again), 'OP_REPEAT_02');
  assert.equal(title(again), VOICE_TEXT.OP_REPEAT_02);
  assert.equal(storage.map.get(ASKED_KEY), '2');
});

test('a new session (empty storage) starts with the first-call line', () => {
  toQuestion({ storage: store() });
  assert.equal(question(toQuestion({ storage: store() })), 'OP_CALL_01');
});

test('blocked sessionStorage falls back to memory for this page', () => {
  const asked = createAskedCount({ storage: store({ broken: true }) });
  assert.deepEqual([asked.next(), asked.next(), asked.next()], [1, 2, 3]);
  const none = createAskedCount({ storage: null });
  assert.deepEqual([none.next(), none.next()], [1, 2]);
});

test('a stored value that is not a count is read as none', () => {
  for (const bad of ['', 'abc', '-3', '0']) {
    const storage = store();
    storage.map.set(ASKED_KEY, bad);
    assert.equal(createAskedCount({ storage }).next(), 1, JSON.stringify(bad));
  }
});

test('a write that fails (full quota) still counts in memory', () => {
  const storage = store();
  storage.setItem = () => {
    throw new DOMException('full', 'QuotaExceededError');
  };
  const asked = createAskedCount({ storage });
  assert.deepEqual([asked.next(), asked.next()], [1, 2]);
});
