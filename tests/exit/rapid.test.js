import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { COPY } from '../../src/exit/copy.js';
import { mountExitDialog } from '../../src/exit/dialog.js';
import { button, createFakeDocument } from '../share/fake-dom.js';

beforeEach(() => (globalThis.document = createFakeDocument()));
afterEach(() => delete globalThis.document);

const TIMES = 20;
function mount() {
  const log = [];
  const dialog = mountExitDialog({ year: 1985, onChoice: (k) => log.push(`choice:${k}`), onClosed: (k) => log.push(`closed:${k}`) });
  return { ...dialog, log };
}

test('20 Leave clicks in one tick make one choice and one close', () => {
  const { node, log } = mount();
  const leave = button(node, COPY.BTN_EXIT_03);
  for (let i = 0; i < TIMES; i++) leave.click();
  assert.deepEqual(log, ['choice:LEAVE', 'closed:LEAVE']);
  assert.equal(node.isConnected, false);
});

test('20 Escapes in one tick make one BACK', () => {
  const { node, log } = mount();
  for (let i = 0; i < TIMES; i++) node.dispatch('cancel');
  assert.deepEqual(log, ['choice:BACK', 'closed:BACK']);
});

test('20 mixed Escape, Redial and Leave presses: the first one wins', () => {
  const { node, log } = mount();
  for (let i = 0; i < TIMES; i++) {
    if (i % 3 === 0) button(node, COPY.BTN_EXIT_02)?.click();
    else if (i % 3 === 1) button(node, COPY.BTN_EXIT_03)?.click();
    else node.dispatch('cancel');
  }
  assert.deepEqual(log, ['choice:REDIAL', 'closed:REDIAL']);
});
