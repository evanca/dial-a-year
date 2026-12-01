import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { COPY, DECOR } from '../../src/dare/copy.js';
import { mountDare } from '../../src/dare/dialog.js';
import { GUARD_MS } from '../../src/dare/timing.js';
import { button, byId, createFakeDocument, find, focusables, spokenText } from '../share/fake-dom.js';

let doc;
let clock;
beforeEach(() => {
  doc = globalThis.document = createFakeDocument();
  clock = 0;
});
afterEach(() => delete globalThis.document);

function open() {
  const choices = [];
  const dare = mountDare({ onChoice: (k) => choices.push(k), now: () => clock });
  dare.open();
  clock += GUARD_MS;
  return { dare, node: dare.node, choices };
}
const named = (node, attr) => byId(node, node.getAttribute(attr));
const labels = (node) => focusables(node).map((b) => b.textContent);

test('C02 is a named modal with two real buttons, Yes focused', () => {
  const { node } = open();
  assert.equal(node.tagName, 'DIALOG');
  assert.equal(node.open, true);
  assert.equal(named(node, 'aria-labelledby').textContent, COPY.TXT_DARE_01);
  assert.equal(named(node, 'aria-describedby').textContent, COPY.TXT_DARE_02);
  assert.deepEqual(labels(node), [COPY.BTN_DARE_01, COPY.BTN_DARE_02]);
  for (const b of focusables(node)) assert.equal(b.type, 'button');
  assert.equal(doc.activeElement, button(node, COPY.BTN_DARE_01));
});

test('Yes and No report once; a second press is ignored until re-armed', () => {
  const { node, choices } = open();
  button(node, COPY.BTN_DARE_01).click();
  button(node, COPY.BTN_DARE_02).click();
  assert.deepEqual(choices, ['YES']);
  assert.equal(button(node, COPY.BTN_DARE_02).getAttribute('aria-disabled'), 'true');
});

test('the input guard drops presses in the first 400 ms', () => {
  const choices = [];
  const dare = mountDare({ onChoice: (k) => choices.push(k), now: () => clock });
  dare.open();
  clock += GUARD_MS - 1;
  button(dare.node, COPY.BTN_DARE_01).click();
  dare.node.dispatch('cancel');
  assert.deepEqual(choices, []);
  clock += 1;
  button(dare.node, COPY.BTN_DARE_01).click();
  assert.deepEqual(choices, ['YES']);
});

test('Escape on the dare declines it, and is not the browser close', () => {
  const { node, choices } = open();
  const cancel = node.dispatch('cancel');
  assert.equal(cancel.defaultPrevented, true);
  assert.deepEqual(choices, ['NO']);
});

test('Escape is taken at keydown and prevented, so the browser never closes the dialog itself', () => {
  const { dare, node, choices } = open();
  const first = button(node, COPY.BTN_DARE_01).dispatch('keydown', { key: 'Escape' });
  assert.equal(first.defaultPrevented, true);
  dare.beginCoward();
  dare.showCowardChoices();
  clock += GUARD_MS;
  const second = button(node, COPY.BTN_COWARD_01).dispatch('keydown', { key: 'Escape' });
  assert.equal(second.defaultPrevented, true);
  assert.deepEqual(choices, ['NO', 'BACK']);
  assert.equal(button(node, COPY.BTN_COWARD_01).dispatch('keydown', { key: 'Enter' }).defaultPrevented, false);
});

test('the coward branch: focus waits on the dialog, then Fine is offered and focused', () => {
  const { dare, node, choices } = open();
  button(node, COPY.BTN_DARE_02).click();
  dare.beginCoward();
  assert.equal(doc.activeElement, node, 'focus never drops to <body>');
  node.dispatch('cancel');
  assert.deepEqual(choices, ['NO'], 'Escape waits while the words regroup');
  const taunt = byId(node, 'dare-taunt');
  assert.notEqual(taunt.hidden, true);
  assert.equal(spokenText(taunt), COPY.AIR_COWARD_01, 'in the air as text, said once');

  dare.showCowardChoices();
  clock += GUARD_MS;
  assert.equal(named(node, 'aria-labelledby'), taunt, 'the taunt names the dialog');
  assert.equal(named(node, 'aria-describedby').textContent, COPY.TXT_COWARD_02);
  assert.deepEqual(labels(node), [COPY.BTN_COWARD_01, COPY.BTN_COWARD_02]);
  assert.equal(doc.activeElement, button(node, COPY.BTN_COWARD_01));
  button(node, COPY.BTN_COWARD_02).click();
  assert.deepEqual(choices, ['NO', 'LEAVE']);
});

test('Escape in the coward branch goes back; the dare returns with Yes focused', () => {
  const { dare, node, choices } = open();
  button(node, COPY.BTN_DARE_02).click();
  dare.beginCoward();
  dare.showCowardChoices();
  clock += GUARD_MS;
  node.dispatch('cancel');
  assert.deepEqual(choices, ['NO', 'BACK']);
  dare.backToDare();
  assert.equal(byId(node, 'dare-taunt'), undefined, 'the taunt has left the air');
  assert.equal(named(node, 'aria-labelledby').textContent, COPY.TXT_DARE_01);
  assert.deepEqual(labels(node), [COPY.BTN_DARE_01, COPY.BTN_DARE_02]);
  assert.equal(doc.activeElement, button(node, COPY.BTN_DARE_01));
  clock += GUARD_MS;
  button(node, COPY.BTN_DARE_01).click();
  assert.deepEqual(choices, ['NO', 'BACK', 'YES']);
});

test('Fine reports FINE; dissolve and fade-out close and remove the dialog once', () => {
  const { dare, node, choices } = open();
  button(node, COPY.BTN_DARE_02).click();
  dare.beginCoward();
  dare.showCowardChoices();
  clock += GUARD_MS;
  button(node, COPY.BTN_COWARD_01).click();
  assert.deepEqual(choices, ['NO', 'FINE']);
  let done = 0;
  dare.dissolve(() => done++);
  assert.equal(done, 1);
  assert.equal(node.open, false);
  assert.equal(node.isConnected, false);

  const second = open();
  second.dare.fadeOut(() => done++);
  assert.equal(done, 2);
  assert.equal(second.node.isConnected, false);
});

test('the utility cluster moves into the open dare, stays reachable, and goes home on close', () => {
  const cluster = doc.createElement('nav');
  const mute = doc.createElement('button');
  mute.textContent = 'Unmute';
  cluster.append(mute);
  doc.body.append(cluster);
  const dare = mountDare({ onChoice() {}, now: () => clock, lend: [cluster] });
  dare.open();
  assert.equal(cluster.parent, dare.node, 'inside the modal, so not inert');
  assert.deepEqual(labels(dare.node), [COPY.BTN_DARE_01, COPY.BTN_DARE_02, 'Unmute'], 'Tab reaches Mute after the answers');
  dare.close();
  assert.equal(cluster.parent, doc.body);
});

test('the dare is a paper ticket on the share shell; the coward branch stamps it', () => {
  const { dare, node } = open();
  assert.ok(node.className.includes('share-dialog--dare'));
  const stamp = find(node, (n) => n.className === 'dr-stamp');
  assert.equal(stamp.hidden, true);
  assert.equal(stamp.getAttribute('aria-hidden'), 'true', 'decoration only');
  button(node, COPY.BTN_DARE_02).click();
  dare.beginCoward();
  dare.showCowardChoices();
  assert.equal(stamp.hidden, false);
  assert.equal(spokenText(node).includes(DECOR.stamp), false);
});

test('keys pressed in the dare never reach the room', () => {
  const seen = [];
  doc.body.addEventListener('keydown', (e) => seen.push(e.type));
  const { node } = open();
  button(node, COPY.BTN_DARE_01).dispatch('keydown');
  assert.deepEqual(seen, []);
});

test('reduced motion: no rise and no smoke specks', () => {
  doc = globalThis.document = createFakeDocument({ animations: true });
  const dare = mountDare({ onChoice() {}, reduced: true, now: () => clock });
  dare.open();
  assert.equal(dare.node.dataset.motion, 'reduced');
  assert.ok(doc.running.every((a) => !a.frames.some((f) => f.transform)), 'opacity only');
  dare.dissolve();
  assert.equal(doc.running.at(-1).options.duration, 200);
});
