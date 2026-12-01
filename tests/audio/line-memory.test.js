import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLineMemory, HEARD_KEY } from '../../src/audio/line-memory.js';
import { chosenCues, CHOSEN_LINES } from '../../src/call/timing.js';
import { createTakes } from '../../src/audio/takes.js';
import { CHOSEN_TAKES, repeatPool, VOICE_TEXT, WHISPER_TAKES } from '../../src/audio/voice-cues.js';
import { TUNNEL_WHISPERS, tunnelCues } from '../../src/tunnel/sequence.js';
import { COPY } from '../../src/call/copy.js';
import { toQuestion } from '../call/harness.js';

function store() {
  const map = new Map();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
}

test('a pool plays whole the first time, then the least recently heard line, never twice in a row', () => {
  const memory = createLineMemory({ storage: store() });
  assert.deepEqual(memory.pick(['a', 'b', 'c']), ['a', 'b', 'c']);
  const later = [1, 2, 3, 4, 5, 6].map(() => memory.pick(['a', 'b', 'c'])[0]);
  assert.deepEqual(later, ['a', 'b', 'c', 'a', 'b', 'c']);
  for (let i = 1; i < later.length; i++) assert.notEqual(later[i], later[i - 1]);
});

test('an unheard line beats a heard one: a new file joins the pool and plays next', () => {
  const memory = createLineMemory({ storage: store() });
  memory.pick(['a', 'b']);
  assert.deepEqual(memory.pick(['a', 'b', 'new']), ['new']);
});

test('later: 0 plays a pool once a session; a pool of one with later: 1 repeats', () => {
  const memory = createLineMemory({ storage: store() });
  assert.deepEqual(memory.pick(['w'], { later: 0 }), ['w']);
  assert.deepEqual(memory.pick(['w'], { later: 0 }), []);
  assert.deepEqual(memory.pick(['solo']), ['solo']);
  assert.deepEqual(memory.pick(['solo']), ['solo']);
});

test('the memory survives a reload, a new session starts fresh, bad storage is ignored', () => {
  const storage = store();
  createLineMemory({ storage }).pick(['a', 'b']);
  assert.deepEqual(createLineMemory({ storage }).pick(['a', 'b']), ['a']);
  assert.deepEqual(createLineMemory({ storage: store() }).pick(['a', 'b']), ['a', 'b']);
  for (const bad of ['nope', '[1]', '{"a":"x"}', 'null']) {
    const s = store();
    s.map.set(HEARD_KEY, bad);
    assert.deepEqual(createLineMemory({ storage: s }).pick(['a']), ['a'], bad);
  }
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const memory = createLineMemory({ storage: broken });
  assert.deepEqual(memory.pick(['a', 'b']), ['a', 'b']);
  assert.deepEqual(memory.pick(['a', 'b']), ['a'], 'held in memory for the page');
});

test('first: n plays only the first n of a fresh pool; latest names the last heard', () => {
  const memory = createLineMemory({ storage: store() });
  assert.equal(memory.latest(['a', 'b', 'c']), null);
  assert.deepEqual(memory.pick(['a', 'b', 'c'], { first: 1 }), ['a']);
  assert.deepEqual(memory.pick(['a', 'b', 'c'], { first: 1 }), ['b']);
  assert.equal(memory.latest(['a', 'b', 'c']), 'b');
});

const take = (id) => ({ id, text: VOICE_TEXT[id] });

test('takes: each slot plays the least recently heard take; last() repeats it; a slot with no pool plays itself', () => {
  const takes = createTakes({ memory: createLineMemory({ storage: store() }) });
  const seen = [1, 2, 3, 4, 5].map(() => takes.next('OP_VALID_01').id);
  assert.deepEqual(seen, ['OP_VALID_02', 'OP_VALID_03', 'OP_VALID_04', 'OP_VALID_05', 'OP_VALID_02']);
  assert.deepEqual(takes.last('OP_VALID_01'), take('OP_VALID_02'));
  assert.deepEqual(takes.next('OP_CALL_01'), { id: 'OP_CALL_01', text: null });
  assert.deepEqual(takes.next('OP_REPEAT_01', repeatPool(3)), take('OP_REPEAT_03'));
  assert.deepEqual(repeatPool(9), ['OP_REPEAT_05', 'OP_REPEAT_06']);
});

test('a later chosen run is shorter: one line, then the chuckle; the words are those of its take', () => {
  const first = chosenCues({ lines: CHOSEN_LINES.map((id, i) => ({ id, take: take(CHOSEN_TAKES[i]) })), whisper: { take: take(WHISPER_TAKES[0]) } });
  const later = chosenCues({ lines: [{ id: CHOSEN_LINES[0], take: take(CHOSEN_TAKES[3]) }], whisper: false });
  const end = (cues) => cues.find((c) => c.id === 'CALL_MOVE_ON').at;
  assert.ok(end(later) < end(first));
  const line = later.find((c) => c.id === 'OP_CHOSEN_01');
  assert.equal(line.data.text, VOICE_TEXT[CHOSEN_TAKES[3]]);
  assert.equal(line.data.voice, CHOSEN_TAKES[3]);
  assert.ok(!later.some((c) => c.id === 'WHISPER_01' || c.id === 'SFX_SECOND_VOICE_01'));
  assert.ok(later.some((c) => c.id === 'SFX_CHUCKLE_01'));
});

test('the tunnel keeps only the whisper places asked for, at their own times, with the words of their takes', () => {
  const all = tunnelCues();
  const one = tunnelCues({ whispers: [{ id: 'WHISPER_03', take: take('WHISPER_09') }] });
  assert.deepEqual(one.filter((c) => TUNNEL_WHISPERS.includes(c.id)).map((c) => c.id), ['WHISPER_03']);
  const place = one.find((c) => c.id === 'WHISPER_03');
  assert.equal(place.at, all.find((c) => c.id === 'WHISPER_03').at);
  assert.deepEqual([place.data.line, place.data.caption], ['WHISPER_09', VOICE_TEXT.WHISPER_09]);
  assert.equal(place.data.voice, undefined, 'a whisper has no recording');
  assert.equal(one.length, all.length - 2);
});

// Calls in one session, each to the chosen lines.
function chosenRun(storage) {
  const t = toQuestion({ storage });
  t.press(COPY.BTN_CALL_01);
  t.loop.advance(20000);
  return t;
}

test('S05: a later call says one fresh chosen line and shows a fresh whisper on the TV, never the one from the last call', () => {
  const storage = store();
  const spoken = (t) => t.sound.log.filter(([k, id]) => k === 'voice' && /^(OP_CHOSEN|WHISPER)/.test(id)).map(([, id]) => id);
  const first = chosenRun(storage);
  assert.deepEqual(spoken(first), CHOSEN_TAKES.slice(0, 3), 'the whisper is never spoken');
  assert.deepEqual(first.tvShown, [VOICE_TEXT[WHISPER_TAKES[0]]]);
  const second = chosenRun(storage);
  assert.deepEqual(spoken(second), [CHOSEN_TAKES[3]]);
  assert.ok(second.air.includes(VOICE_TEXT[CHOSEN_TAKES[3]]), 'its caption is its own line');
  assert.deepEqual(second.tvShown, [VOICE_TEXT[WHISPER_TAKES[1]]]);
  assert.deepEqual(chosenRun(storage).tvShown, [VOICE_TEXT[WHISPER_TAKES[2]]]);
});

test('the whisper pool rotates through all 8 before any repeats', () => {
  const takes = createTakes({ memory: createLineMemory({ storage: store() }) });
  const heard = Array.from({ length: 8 }, (_, i) => takes.next(i % 2 ? 'WHISPER_01' : 'WHISPER_03').id);
  assert.equal(new Set(heard).size, 8);
});
