import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { COPY } from '../../src/exit/copy.js';
import { mountExitDialog } from '../../src/exit/dialog.js';
import { button, byId, createFakeDocument, focusables, spokenText } from '../share/fake-dom.js';

let doc;
beforeEach(() => (doc = globalThis.document = createFakeDocument()));
afterEach(() => delete globalThis.document);

const named = (node, attr) => byId(node, node.getAttribute(attr));
function mount(year = null) {
  const log = [];
  const dialog = mountExitDialog({ year, onChoice: (k) => log.push(`choice:${k}`), onClosed: (k) => log.push(`closed:${k}`) });
  return { ...dialog, log };
}

test('phone variant: title, body, Keep Dialing then Leave the Room, focus on Keep Dialing', () => {
  const { node } = mount();
  assert.equal(node.open, true);
  assert.equal(named(node, 'aria-labelledby').textContent, COPY.TXT_EXIT_01);
  assert.equal(named(node, 'aria-describedby').textContent, COPY.TXT_EXIT_02);
  assert.deepEqual(focusables(node).map((n) => n.textContent), [COPY.BTN_EXIT_04, COPY.BTN_EXIT_03]);
  assert.equal(doc.activeElement, button(node, COPY.BTN_EXIT_04));
  assert.equal(node.dataset.variant, 'phone');
});

test('board variant: Stay in {year}, Dial Another Year, Leave the Room, in that order', () => {
  const { node } = mount(1985);
  assert.deepEqual(focusables(node).map((n) => n.textContent), ['Stay in 1985', COPY.BTN_EXIT_02, COPY.BTN_EXIT_03]);
  assert.equal(doc.activeElement, button(node, 'Stay in 1985'));
  assert.equal(node.dataset.variant, 'board');
});

test('a screen reader hears the copy, not the slip decoration', () => {
  const { node } = mount(1985);
  assert.equal(spokenText(node), `${COPY.TXT_EXIT_01}${COPY.TXT_EXIT_02}Stay in 1985${COPY.BTN_EXIT_02}${COPY.BTN_EXIT_03}`);
});

test('the first choice wins: one event, buttons disabled, closed and removed', () => {
  const { node, log, buttons } = mount(1985);
  const leave = button(node, COPY.BTN_EXIT_03);
  leave.click();
  leave.click();
  button(node, 'Stay in 1985').click();
  assert.deepEqual(log, ['choice:LEAVE', 'closed:LEAVE']);
  assert.ok(buttons.every((b) => b.getAttribute('aria-disabled') === 'true'));
  assert.equal(node.open, false);
  assert.equal(node.isConnected, false);
});

test('Escape is BACK, handled instead of the browser close', () => {
  const { node, log } = mount();
  const cancel = node.dispatch('cancel');
  assert.equal(cancel.defaultPrevented, true);
  assert.deepEqual(log, ['choice:BACK', 'closed:BACK']);
});

test('Dial Another Year sends REDIAL; the year is text, never markup', () => {
  const { node, log } = mount('<b>1985</b>');
  assert.equal(button(node, 'Stay in <b>1985</b>').textContent, 'Stay in <b>1985</b>');
  button(node, COPY.BTN_EXIT_02).click();
  assert.deepEqual(log, ['choice:REDIAL', 'closed:REDIAL']);
});

test('keys pressed in the dialog never reach the room', () => {
  const seen = [];
  doc.body.addEventListener('keydown', (e) => seen.push(e.type));
  const { node } = mount();
  button(node, COPY.BTN_EXIT_04).dispatch('keydown');
  assert.deepEqual(seen, []);
});
