// The gift preview: the real invitation words, and nothing to press.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { COPY } from '../../src/share/copy.js';
import { giftPreview } from '../../src/share/gift-preview.js';
import { invitation } from '../../src/share/objects.js';
import { createFakeDocument, spokenText, walk } from './fake-dom.js';

beforeEach(() => (globalThis.document = createFakeDocument()));
afterEach(() => delete globalThis.document);

const ART = '/art/';
const buttons = (root) => [...walk(root)].filter((n) => n.tagName === 'BUTTON');

test('the preview says what a real invitation() says for the same year, name and message', () => {
  for (const [name, message] of [['Anna', 'Many happy returns.'], [null, null], ['Zoë', null]]) {
    const real = invitation({ id: 'real', year: 1985, art: ART, birthday: { name, message } });
    const { node } = giftPreview({ id: 'p', year: 1985, name, message, art: ART });
    assert.equal(spokenText(node), spokenText({ children: real.object, tagName: 'DIV' }));
  }
});

test('the preview is named, and Enter and Explore are disabled and do nothing', () => {
  const { node } = giftPreview({ id: 'p', year: 1985, name: 'Anna', message: null, art: ART });
  assert.equal(node.getAttribute('aria-label'), COPY.giftPreviewLabel);
  const [enter, explore] = buttons(node);
  assert.equal(buttons(node).length, 2);
  for (const b of [enter, explore]) {
    assert.equal(b.disabled, true);
    assert.equal(b.tabIndex, -1);
  }
  const events = [];
  const was = globalThis.location;
  globalThis.location = { assign: (u) => events.push(u), href: 'x' };
  try {
    enter.click();
    explore.click();
  } finally {
    if (was === undefined) delete globalThis.location; else globalThis.location = was;
  }
  assert.deepEqual(events, []);
  assert.equal(globalThis.location?.href, was?.href);
});

test('the preview mentions no Day_Card', () => {
  const { node } = giftPreview({ id: 'p', year: 1985, name: 'Anna', message: null, art: ART });
  assert.ok(!/around the day you were born/i.test(spokenText(node)));
  assert.ok(![...walk(node)].some((n) => /day-card/.test(n.className ?? '')));
});
