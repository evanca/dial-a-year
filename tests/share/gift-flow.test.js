// The gift dialog on the fake DOM.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { forAll } from './pbt.js';
import { COPY } from '../../src/share/copy.js';
import { mountGiftFlow } from '../../src/share/gift-flow.js';
import { button, byId, createFakeDocument, find, walk } from './fake-dom.js';

let doc;
beforeEach(() => (doc = globalThis.document = createFakeDocument()));
afterEach(() => delete globalThis.document);

const HREF = 'https://d.test/game/?year=1985&view=x';
const settle = () => new Promise((resolve) => setImmediate(resolve));
const part = (node, className) => find(node, (n) => n.className === className);
const status = (node) => find(node, (n) => n.getAttribute('role') === 'status');
const date = (node) => find(node, (n) => n.type === 'date');
const link = (node) => part(node, 'sd-link');

function mount(extra = {}) {
  const written = [];
  const shared = [];
  const navigator = { clipboard: { writeText: async (t) => written.push(t) }, ...extra.navigator };
  const closed = [];
  const node = mountGiftFlow({ href: HREF, onClose: () => closed.push(1), navigator, art: '/art/', ...extra, ...{ navigator } });
  return { node, written, shared, closed };
}
function setDate(node, value) {
  const input = date(node);
  input.value = value;
  input.validity = { badInput: false };
  input.dispatch('input');
}
const WANT = 'https://d.test/?year=1985&bday=1#born=1985-05-12';

test('opens as a modal with focus on the date field, and the link is withheld', () => {
  const { node } = mount();
  assert.equal(node.open, true);
  assert.equal(byId(node, node.getAttribute('aria-labelledby')).textContent, COPY.giftTitle);
  assert.equal(doc.activeElement, date(node));
  assert.equal(link(node).value, '');
  assert.equal(button(node, COPY.copyLink).disabled, true);
  assert.equal(button(node, COPY.previewOpen).disabled, true);
});

test('a blank-name, blank-message gift reaches a copied link in 3 actions: open, date, copy', async () => {
  const { node, written } = mount();
  setDate(node, '1985-05-12');
  assert.equal(link(node).value, WANT);
  button(node, COPY.copyLink).click();
  await settle();
  assert.deepEqual(written, [WANT]);
  assert.equal(status(node).textContent, COPY.copied);
});

test('Copy copies exactly the displayed link, name and message included', async () => {
  const { node, written } = mount();
  setDate(node, '1985-05-12');
  const name = part(node, 'sd-bday-name');
  name.value = 'Anna';
  name.dispatch('input');
  find(node, (n) => n.type === 'radio' && n.checked).checked = false;
  find(node, (n) => n.type === 'radio' && n.value === '3').checked = true;
  find(node, (n) => n.className === 'sd-msgs').dispatch('change');
  button(node, COPY.copyLink).click();
  await settle();
  assert.equal(written[0], link(node).value);
  assert.match(written[0], /for=Anna/);
  assert.match(written[0], /msg=3/);
});

test('a failed copy says so and selects the field', async () => {
  const { node } = mount({ navigator: { clipboard: { writeText: async () => { throw new Error('no'); } } } });
  setDate(node, '1985-05-12');
  button(node, COPY.copyLink).click();
  await settle();
  assert.equal(status(node).textContent, COPY.copyFailed);
  assert.equal(link(node).selected, true);
});

test('Share… appears only with navigator.share, and shares the link', () => {
  assert.equal(button(mount().node, COPY.shareNative), undefined);
  const shared = [];
  const { node } = mount({ navigator: { share: async (d) => shared.push(d) } });
  setDate(node, '1985-05-12');
  button(node, COPY.shareNative).click();
  assert.deepEqual(shared, [{ url: WANT }]);
});

test('the link is withheld and Copy disabled while the date is wrong, and a copy press does nothing', async () => {
  const { node, written } = mount();
  setDate(node, '1985-05-12');
  setDate(node, '1999-02-29');
  assert.equal(link(node).value, '');
  assert.equal(button(node, COPY.copyLink).disabled, true);
  assert.equal(button(node, COPY.previewOpen).disabled, true);
  button(node, COPY.copyLink).click();
  await settle();
  assert.deepEqual(written, []);
});

test('the preview opens, follows the name, and closes with values kept and focus on its toggle', () => {
  const { node } = mount();
  setDate(node, '1985-05-12');
  const toggle = button(node, COPY.previewOpen);
  toggle.click();
  const box = part(node, 'sd-gift-preview');
  assert.equal(box.hidden, false);
  assert.equal(toggle.textContent, COPY.previewClose);
  assert.equal(doc.activeElement, toggle);
  assert.ok(find(box, (n) => n.className === 'gift-preview'));
  assert.match(box.textContent, /1985/);
  const name = part(node, 'sd-bday-name');
  name.value = 'Anna';
  name.dispatch('input');
  assert.match(box.textContent, /Anna/);
  toggle.click();
  assert.equal(box.hidden, true);
  assert.equal(box.textContent, '');
  assert.equal(toggle.textContent, COPY.previewOpen);
  assert.equal(name.value, 'Anna');
  assert.equal(date(node).value, '1985-05-12');
  assert.equal(doc.activeElement, toggle);
});

test('a wrong date closes an open preview', () => {
  const { node } = mount();
  setDate(node, '1985-05-12');
  button(node, COPY.previewOpen).click();
  setDate(node, '');
  assert.equal(part(node, 'sd-gift-preview').hidden, true);
  assert.equal(button(node, COPY.previewOpen).disabled, true);
});

test('Close and Escape close the dialog and call onClose once; keys stay inside', () => {
  let { node, closed } = mount();
  const seen = [];
  doc.body.addEventListener('keydown', () => seen.push(1));
  date(node).dispatch('keydown', { key: 'a' });
  assert.deepEqual(seen, []);
  button(node, COPY.close).click();
  button(node, COPY.close).click();
  assert.equal(closed.length, 1);
  assert.equal(node.isConnected, false);

  ({ node, closed } = mount());
  assert.equal(node.dispatch('cancel').defaultPrevented, true);
  assert.equal(closed.length, 1);
});

test('nothing is stored or sent: storage, history and fetch are never touched', async () => {
  const trap = (name) => Object.defineProperty(globalThis, name, { configurable: true, get() { throw new Error(`${name} touched`); } });
  const saved = ['localStorage', 'sessionStorage', 'history', 'fetch'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  for (const [k] of saved) trap(k);
  try {
    const { node } = mount();
    setDate(node, '1985-05-12');
    button(node, COPY.previewOpen).click();
    button(node, COPY.copyLink).click();
    await settle();
    button(node, COPY.close).click();
  } finally {
    for (const [k, d] of saved) {
      if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k];
    }
  }
});

test('50 open and close rounds leave the same node and listener counts', () => {
  const listeners = { add: 0, remove: 0 };
  doc.addEventListener = () => (listeners.add += 1);
  doc.removeEventListener = () => (listeners.remove += 1);
  const count = () => [...walk(doc.body)].length;
  const before = count();
  for (let i = 0; i < 50; i += 1) {
    const { node } = mount();
    setDate(node, '1985-05-12');
    button(node, COPY.previewOpen).click();
    button(node, COPY.close).click();
  }
  assert.equal(count(), before);
  assert.equal(listeners.add - listeners.remove, 0);
});

test('Feature: birthday-gift, Property 10: Rapid repeated Copy presses announce once each and never change the link', async () => {
  const presses = [];
  forAll('rapid copy', 200, (r) => r.int(1, 50), (n) => presses.push(n));
  const { node, written } = mount();
  setDate(node, '1985-05-12');
  const text = status(node).children[0];
  let announced = 0;
  Object.defineProperty(text, 'textContent', {
    configurable: true,
    get: () => text.children.map((c) => c.textContent).join(''),
    set(v) { if (v === COPY.copied) announced += 1; text.children = []; if (v) text.append(String(v)); },
  });
  let total = 0;
  for (const n of presses) {
    const before = link(node).value;
    for (let i = 0; i < n; i += 1) button(node, COPY.copyLink).click();
    await settle();
    total += n;
    assert.equal(link(node).value, before);
  }
  assert.equal(written.length, total);
  assert.equal(announced, total);
});
