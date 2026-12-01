import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { COPY, DECOR } from '../../src/call/copy.js';
import { mountCallCard } from '../../src/call/dialog.js';
import { GUARD_MS } from '../../src/call/timing.js';
import { button, byId, createFakeDocument, focusables, spokenText } from '../share/fake-dom.js';

let doc;
let clock;
beforeEach(() => {
  doc = globalThis.document = createFakeDocument();
  clock = 0;
});
afterEach(() => delete globalThis.document);

function open(kind, extra = {}) {
  const choices = [];
  const card = mountCallCard({ kind, year: 1985, onChoice: (c) => choices.push(c), now: () => clock, ...extra });
  clock += GUARD_MS;
  return { card, node: card.node, choices };
}
const named = (node, attr) => byId(node, node.getAttribute(attr));
const labels = (node) => focusables(node).map((b) => b.textContent);

test('C04 is a named modal: eyebrow, the year, the question, the warning, Call the Number focused', () => {
  const { node } = open('warning');
  assert.equal(node.tagName, 'DIALOG');
  assert.equal(node.open, true);
  assert.equal(named(node, 'aria-labelledby').textContent, COPY.TXT_OUT_02);
  assert.equal(named(node, 'aria-describedby').textContent, COPY.TXT_OUT_03);
  assert.equal(spokenText(node), [COPY.TXT_OUT_01, '1985', COPY.TXT_OUT_02, COPY.TXT_OUT_03, COPY.BTN_OUT_01, COPY.BTN_OUT_02].join(''));
  assert.deepEqual(labels(node), [COPY.BTN_OUT_01, COPY.BTN_OUT_02]);
  for (const b of focusables(node)) assert.equal(b.type, 'button');
  assert.equal(doc.activeElement, button(node, COPY.BTN_OUT_01));
});

test('C05 asks with its buttons disabled and focus on the question, until enabled', () => {
  const { card, node, choices } = open('question');
  assert.equal(named(node, 'aria-labelledby').textContent, COPY.OP_CALL_01);
  assert.equal(node.getAttribute('aria-describedby'), null);
  assert.equal(spokenText(node), [COPY.TXT_CALL_01, COPY.OP_CALL_01, COPY.BTN_CALL_01, COPY.BTN_CALL_02].join(''));
  assert.equal(doc.activeElement, named(node, 'aria-labelledby'));
  for (const b of focusables(node)) assert.equal(b.getAttribute('aria-disabled'), 'true');
  button(node, COPY.BTN_CALL_01).click();
  assert.deepEqual(choices, []);
  card.enable();
  assert.equal(doc.activeElement, button(node, COPY.BTN_CALL_01));
  button(node, COPY.BTN_CALL_01).click();
  assert.deepEqual(choices, ['CHOSEN']);
});

test('C05 takes OP_REPEAT_01 as its title on a repeat call', () => {
  const { node } = open('question', { title: COPY.OP_REPEAT_01 });
  assert.equal(named(node, 'aria-labelledby').textContent, COPY.OP_REPEAT_01);
});

test('the wrong-number card is named by its note; the printed form and stamp are hidden', () => {
  const { node } = open('wrong');
  assert.equal(named(node, 'aria-labelledby').textContent, COPY.TXT_WRONG_01);
  assert.equal(spokenText(node), COPY.TXT_WRONG_01 + COPY.BTN_WRONG_01);
  assert.ok(!spokenText(node).includes(DECOR.stamp));
  assert.equal(doc.activeElement, button(node, COPY.BTN_WRONG_01));
});

test('Escape is each card\'s safe way out, taken at keydown and prevented', () => {
  for (const [kind, expected] of [['warning', 'BACK'], ['question', 'WRONG'], ['wrong', 'SKIP']]) {
    const { node, choices } = open(kind);
    const e = node.dispatch('keydown', { key: 'Escape' });
    assert.equal(e.defaultPrevented, true);
    assert.deepEqual(choices, [expected], kind);
    node.remove();
  }
  const { node, choices } = open('warning');
  assert.equal(node.dispatch('cancel').defaultPrevented, true);
  assert.deepEqual(choices, ['BACK']);
});

test('the input guard drops presses for 400 ms, and a held Enter never presses', () => {
  const choices = [];
  const card = mountCallCard({ kind: 'warning', year: 1985, onChoice: (c) => choices.push(c), now: () => clock });
  clock += GUARD_MS - 1;
  button(card.node, COPY.BTN_OUT_01).click();
  card.node.dispatch('keydown', { key: 'Escape' });
  assert.deepEqual(choices, []);
  clock += 1;
  const held = button(card.node, COPY.BTN_OUT_01).dispatch('keydown', { key: 'Enter', repeat: true });
  assert.equal(held.defaultPrevented, true);
  const fresh = button(card.node, COPY.BTN_OUT_01).dispatch('keydown', { key: 'Enter' });
  assert.equal(fresh.defaultPrevented, false);
});

test('the first choice wins and locks every button', () => {
  const { node, choices } = open('warning');
  button(node, COPY.BTN_OUT_02).click();
  button(node, COPY.BTN_OUT_01).click();
  node.dispatch('keydown', { key: 'Escape' });
  assert.deepEqual(choices, ['SCARED']);
  for (const b of focusables(node)) assert.equal(b.getAttribute('aria-disabled'), 'true');
});

test('Mute and Settings ride inside the open card and go home when it closes', () => {
  const home = doc.createElement('div');
  const cluster = doc.createElement('nav');
  const mute = doc.createElement('button');
  mute.textContent = 'Unmute';
  cluster.append(mute);
  home.append(cluster);
  doc.body.append(home);
  const { card, node } = open('question', { lend: [cluster] });
  assert.equal(cluster.parentNode, node, 'reachable while the modal is open');
  assert.equal(button(node, 'Unmute'), mute);
  let closed = false;
  card.close(() => (closed = true));
  assert.equal(cluster.parentNode, home);
  assert.equal(closed, true);
  assert.equal(node.isConnected, false);
});
