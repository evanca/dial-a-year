import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createAirText } from '../../src/air-text/index.js';
import { createCallAir } from '../../src/call/air-text.js';
import { COPY } from '../../src/call/copy.js';
import { createFakeDocument, spokenText } from '../share/fake-dom.js';

afterEach(() => delete globalThis.document);

function setup() {
  const doc = (globalThis.document = createFakeDocument());
  const air = createAirText({ parent: doc.body, reduced: true, raf: null, schedule: (fn) => (fn(), () => {}) });
  return { doc, air, call: createCallAir({ air }) };
}

test('Operator lines form on the real air-text layer, one line in the air at a time', () => {
  const { air, call } = setup();
  call.show(COPY.OP_CHOSEN_01, { id: 'OP_CHOSEN_01' });
  assert.equal(air.lines.length, 1);
  assert.equal(air.lines[0].node.id, 'air-OP_CHOSEN_01');
  assert.match(air.lines[0].node.className, /air-line--call/);
  call.show(COPY.OP_CHOSEN_02, { id: 'OP_CHOSEN_02' });
  assert.deepEqual(air.lines.map((l) => l.node.id), ['air-OP_CHOSEN_02'], 'the last line has gone');
  call.hide();
  assert.equal(air.lines.length, 0);
});

test('a screen reader meets the air line once, not once per glyph', () => {
  const { doc, call } = setup();
  call.show(COPY.OP_VALID_01, { id: 'OP_VALID_01' });
  const words = COPY.OP_VALID_01.split(' ');
  const spoken = spokenText(doc.body);
  assert.equal(spoken.split(words[0]).length - 1, 1);
  assert.ok(!spoken.includes(COPY.OP_VALID_01 + COPY.OP_VALID_01));
});
