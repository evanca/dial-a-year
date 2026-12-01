// On the S04/S05 cards: each line once on screen. A card's title is
// never also in the air, and no Operator line in the air is a card's text.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { COPY } from '../../src/call/copy.js';
import { byId } from '../share/fake-dom.js';
import { setup } from './harness.js';

afterEach(() => delete globalThis.document);

const shown = (t) => {
  const node = t.scene.card?.node;
  return node ? byId(node, node.getAttribute('aria-labelledby'))?.textContent : null;
};

for (const [answer, end] of [[COPY.BTN_CALL_01, 14000], [COPY.BTN_CALL_02, 3100]]) {
  test(`no card title is also in the air (${answer})`, () => {
    const t = setup();
    const titles = new Set();
    const watch = (ms) => {
      for (let k = 0; k < ms; k += 100) {
        t.loop.advance(100);
        const title = shown(t);
        if (title) titles.add(title);
      }
    };
    t.dial();
    watch(4300);
    t.press(COPY.BTN_OUT_01);
    watch(15000);
    t.press(answer);
    watch(end);
    assert.ok(titles.has(COPY.TXT_OUT_02) && titles.has(COPY.OP_CALL_01), [...titles].join(' | '));
    for (const title of titles) assert.ok(!t.air.includes(title), `"${title}" is on the card, so not in the air`);
  });
}
