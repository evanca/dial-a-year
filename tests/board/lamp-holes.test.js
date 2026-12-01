// No lamp light on Spotify cover art: the board's soft-light lamp
// gets a mask with one hole per cover, and the rest of the board stays lit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLampHoles, lampMask } from '../../src/board/lamp-holes.js';

const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });

function fakeBoard(arts) {
  const style = new Map();
  const listeners = new Map();
  const lamp = {
    getBoundingClientRect: () => rect(40, 100, 1000, 600),
    style: { setProperty: (k, v) => style.set(k, v), removeProperty: (k) => style.delete(k) },
  };
  const cork = {
    querySelectorAll: (sel) => (sel === '.spotify-art' ? arts.map((r) => ({ getBoundingClientRect: () => r })) : []),
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: (type) => listeners.delete(type),
  };
  return { lamp, cork, style, listeners };
}

test('the mask is the full lamp with each cover XORed out, at the cover\'s box', () => {
  assert.equal(lampMask([]), null);
  const mask = lampMask([{ x: 10, y: 20, w: 140, h: 140 }, { x: 300.256, y: 5, w: 90, h: 90 }]);
  assert.equal(mask['mask-image'], 'linear-gradient(#000 0 0), linear-gradient(#000 0 0), linear-gradient(#000 0 0)');
  assert.equal(mask['mask-size'], '100% 100%, 140px 140px, 90px 90px');
  assert.equal(mask['mask-position'], '0 0, 10px 20px, 300.26px 5px');
  assert.equal(mask['mask-composite'], 'exclude, exclude, exclude');
  assert.equal(mask['mask-repeat'], 'no-repeat, no-repeat, no-repeat');
});

test('the board cuts a hole in the lamp at each cover, relative to the lamp, and none without a cover', () => {
  const arts = [rect(140, 160, 120, 120)];
  const b = fakeBoard(arts);
  const holes = createLampHoles({ cork: b.cork, lamp: b.lamp, win: {} });
  holes.update();
  assert.equal(b.style.get('mask-position'), '0 0, 100px 60px');
  assert.equal(b.style.get('mask-size'), '100% 100%, 120px 120px');
  // The cover moved (the hover lift): a move event re-cuts.
  arts[0] = rect(140, 152, 120, 120);
  b.listeners.get('transitionend')();
  assert.equal(b.style.get('mask-position'), '0 0, 100px 52px');
  // The cover left (another year, or a card with no cover): the mask goes.
  arts.length = 0;
  holes.cut();
  assert.equal(b.style.get('mask-image'), undefined);
  holes.destroy();
  assert.equal(b.listeners.size, 0);
});

test('the panel: an object with a cover is lifted above the panel lamp', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../../app/main/artifact-objects.css', import.meta.url), 'utf8');
  const panel = readFileSync(new URL('../../app/main/artifact-panel.css', import.meta.url), 'utf8');
  // The lamp is a positioned layer with no z-index; a covered object is positioned with z-index 1.
  assert.match(panel, /\.artifact-lamp \{\s*position: fixed;[^}]*\}/);
  assert.doesNotMatch(panel.match(/\.artifact-lamp \{[^}]*\}/)[0], /z-index/);
  assert.match(panel, /\.obj \{\s*position: relative;/);
  assert.match(css, /\.obj:has\(\.sleeve-cover\) \{[^}]*z-index: 1;/);
});
