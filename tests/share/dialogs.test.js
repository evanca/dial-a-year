import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { COPY, mountBadLink, mountSharedEntry, mountSharePrompt } from '../../src/share/dialogs.js';
import { TIMING } from '../../src/share/motion.js';
import { button, byId, createFakeDocument, find, focusables, spokenText } from './fake-dom.js';

let doc;
const use = (options) => (doc = globalThis.document = createFakeDocument(options));
beforeEach(() => use());
afterEach(() => delete globalThis.document);

const LINK = 'https://d.test/game/?year=1985';
const named = (node, attr) => byId(node, node.getAttribute(attr));
const status = (node) => find(node, (n) => n.getAttribute('role') === 'status');
const settle = () => new Promise((resolve) => setImmediate(resolve));
const calls = () => {
  const list = [];
  const fn = () => list.push(1);
  fn.count = () => list.length;
  return fn;
};

test('entry: the heading reads as one sentence and the seal is Enter {year}', () => {
  const node = mountSharedEntry({ year: 1985, onEnter() {}, onExplore() {} });
  assert.equal(node.open, true);
  assert.equal(named(node, 'aria-labelledby').textContent, COPY.invite(1985));
  assert.equal(named(node, 'aria-describedby').textContent, COPY.inviteAsk);
  assert.deepEqual(focusables(node).map((n) => n.textContent), [COPY.enter(1985), COPY.explore]);
  assert.equal(doc.activeElement, button(node, COPY.enter(1985)));
});

test('entry: Enter closes and enters once; Explore and Escape explore', () => {
  const onEnter = calls();
  const onExplore = calls();
  let node = mountSharedEntry({ year: 1985, onEnter, onExplore });
  const enter = button(node, COPY.enter(1985));
  enter.click();
  enter.click();
  assert.equal(onEnter.count(), 1);
  assert.equal(onExplore.count(), 0);
  assert.equal(node.open, false);
  assert.equal(node.isConnected, false);

  node = mountSharedEntry({ year: 1985, onEnter, onExplore });
  const cancel = node.dispatch('cancel');
  assert.equal(cancel.defaultPrevented, true, 'Escape is handled, not the browser close');
  assert.equal(onExplore.count(), 1);

  node = mountSharedEntry({ year: 1985, onEnter, onExplore });
  button(node, COPY.explore).click();
  assert.equal(onExplore.count(), 2);
  assert.equal(onEnter.count(), 1);
});

test('the dialog itself is no Tab stop, though it scrolls', () => {
  for (const node of [
    mountSharedEntry({ year: 1985, onEnter() {}, onExplore() {} }),
    mountBadLink({ onEnter() {} }),
    mountSharePrompt({ year: 1985, link: LINK, onClose() {}, navigator: {} }),
  ]) assert.equal(node.tabIndex, -1, node.className);
});

test('keys pressed in a dialog never reach the room', () => {
  const seen = [];
  doc.body.addEventListener('keydown', (e) => seen.push(e.type));
  const node = mountSharedEntry({ year: 1985, onEnter() {}, onExplore() {} });
  button(node, COPY.explore).dispatch('keydown');
  assert.deepEqual(seen, []);
});

test('bad link: focus on Enter the Room, the help names the range, Escape enters', () => {
  const onEnter = calls();
  const node = mountBadLink({ onEnter });
  assert.equal(named(node, 'aria-labelledby').textContent, COPY.badLink);
  assert.equal(named(node, 'aria-describedby').textContent, COPY.badLinkHelp);
  assert.equal(COPY.badLinkHelp, 'Dial a year between 1940 and 2025.');
  assert.equal(doc.activeElement, button(node, COPY.enterRoom));
  assert.deepEqual(focusables(node), [button(node, COPY.enterRoom)]);
  node.dispatch('cancel');
  assert.equal(onEnter.count(), 1);
  assert.equal(node.isConnected, false);
});

test('invite: the link field, focus on Copy, and Share… only with the Web Share API', () => {
  let node = mountSharePrompt({ year: 1985, link: LINK, onClose() {}, navigator: {} });
  assert.equal(named(node, 'aria-labelledby').textContent, COPY.shareTitle(1985));
  assert.equal(named(node, 'aria-describedby').textContent, COPY.shareBody);
  const [birthday, field, ...rest] = focusables(node);
  assert.equal(birthday.type, 'checkbox');
  assert.equal(field.value, LINK);
  assert.equal(field.readOnly, true);
  assert.deepEqual(field.selection, [0, 0], 'shows the start of the link');
  assert.deepEqual(rest.map((n) => n.textContent), [COPY.copyLink, COPY.close]);
  assert.equal(doc.activeElement, button(node, COPY.copyLink));
  node.dispatch('cancel');

  const shared = [];
  node = mountSharePrompt({ year: 1985, link: LINK, onClose() {}, navigator: { share: async (data) => shared.push(data) } });
  assert.deepEqual(focusables(node).slice(2).map((n) => n.textContent), [COPY.copyLink, COPY.shareNative, COPY.close]);
  button(node, COPY.shareNative).click();
  assert.deepEqual(shared, [{ url: LINK }]);
});

test('invite: Copy reports success, or selects the field when copying fails', async () => {
  const written = [];
  let node = mountSharePrompt({ year: 1985, link: LINK, onClose() {}, navigator: { clipboard: { writeText: async (t) => written.push(t) } } });
  button(node, COPY.copyLink).click();
  await settle();
  assert.deepEqual(written, [LINK]);
  assert.equal(status(node).textContent, COPY.copied);
  node.dispatch('cancel');

  const refuse = { writeText: async () => { throw new Error('NotAllowedError'); } };
  node = mountSharePrompt({ year: 1985, link: LINK, onClose() {}, navigator: { clipboard: refuse } });
  const field = find(node, (n) => n.className === 'sd-link');
  button(node, COPY.copyLink).click();
  await settle();
  assert.equal(status(node).textContent, COPY.copyFailed);
  assert.equal(field.selected, true);
});

test('invite: Close and Escape close it', () => {
  const onClose = calls();
  let node = mountSharePrompt({ year: 1985, link: LINK, onClose, navigator: {} });
  button(node, COPY.close).click();
  assert.equal(node.isConnected, false);
  node = mountSharePrompt({ year: 1985, link: LINK, onClose, navigator: {} });
  node.dispatch('cancel');
  assert.equal(onClose.count(), 2);
});

test('decorative lettering is hidden from screen readers', () => {
  const entry = mountSharedEntry({ year: 1985, onEnter() {}, onExplore() {} });
  assert.equal(spokenText(entry), `${COPY.invite(1985)}${COPY.inviteAsk}${COPY.enter(1985)}${COPY.explore}`);
  const invite = mountSharePrompt({ year: 1985, link: LINK, onClose() {}, navigator: {} });
  assert.equal(spokenText(invite), `${COPY.shareTitle(1985)}${COPY.shareBody}${COPY.birthday}${COPY.copyLink}${COPY.close}`);
  const bad = mountBadLink({ onEnter() {} });
  assert.equal(spokenText(bad), `${COPY.badLink}${COPY.badLinkHelp}${COPY.enterRoom}`);
});

test('a close fades the dialog out before it is removed and the handler runs', () => {
  use({ animations: true });
  const onExplore = calls();
  const node = mountSharedEntry({ year: 1985, onEnter() {}, onExplore });
  assert.equal(doc.running.at(-1).options.duration, TIMING.motion.open.duration);
  button(node, COPY.explore).click();
  const fade = doc.running.at(-1);
  assert.equal(fade.options.duration, TIMING.motion.close.duration);
  assert.equal(fade.frames.at(-1).opacity, '0');
  assert.equal(node.isConnected, true, 'still there while it fades');
  assert.equal(onExplore.count(), 0);
  node.dispatch('cancel');
  fade.finish();
  assert.equal(node.isConnected, false);
  assert.equal(onExplore.count(), 1, 'Escape during the fade does not close twice');
});

test('reduced motion: short fades and no stamp pop', async () => {
  use({ animations: true });
  const preference = { reduced: true };
  const node = mountSharePrompt({ year: 1985, link: LINK, onClose() {}, preference, navigator: { clipboard: { writeText: async () => {} } } });
  assert.equal(node.dataset.motion, 'reduced');
  assert.equal(doc.running.at(-1).options.duration, TIMING.reduced.open.duration);
  const before = doc.running.length;
  button(node, COPY.copyLink).click();
  await settle();
  assert.equal(status(node).textContent, COPY.copied);
  assert.equal(doc.running.length, before, 'the status appears without the stamp pop');
  button(node, COPY.close).click();
  assert.equal(doc.running.at(-1).options.duration, TIMING.reduced.close.duration);
});
