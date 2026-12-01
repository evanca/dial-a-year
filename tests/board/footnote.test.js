// The prices footnote on the board: built from the prices file's
// stored as-of month, shown while the prices pin is on screen, and the
// receipt reads "2026*".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFootnote } from '../../src/board/footnote.js';
import { installDom } from './fake-dom.js';
import { setupBoard } from './setup.js';

const TEXT = '* 2026 = average of Jan–Sep 2026, the months published so far (BLS)';

test('the board shows the footnote under the 2026* receipt once prices load', async () => {
  const s = await setupBoard();
  const note = s.doc.body.querySelector('.footnote');
  assert.equal(note.hidden, true, 'nothing to explain before the prices file');
  await s.drain();
  assert.match(s.pin('prices').face.textContent, /= \$3\.09 in 2026\*/);
  assert.equal(note.textContent, TEXT);
  assert.equal(note.hidden, false);
  assert.equal(s.doc.body.querySelectorAll('.footnote').length, 1, 'one footnote');
});

test('the footnote follows the prices pin on and off screen, and needs a partial year', () => {
  const { doc } = installDom();
  let report = null;
  const observed = [];
  const win = {
    IntersectionObserver: class {
      constructor(callback) { report = (isIntersecting) => callback([{ isIntersecting }]); }
      observe(target) { observed.push(target); }
      disconnect() { observed.length = 0; }
    },
  };
  const target = doc.createElement('li');
  const footnote = createFootnote({ parent: doc.body, target, win });
  assert.deepEqual(observed, [target]);
  footnote.set({ year: 2026, footnote: TEXT });
  assert.equal(footnote.node.hidden, true, 'not until the pin is seen');
  report(true);
  assert.equal(footnote.node.hidden, false);
  report(false);
  assert.equal(footnote.node.hidden, true);
  report(true);
  footnote.set(null);
  assert.equal(footnote.node.hidden, true, 'a full year needs no footnote');
  assert.equal(footnote.node.textContent, '');
  footnote.dispose();
  assert.equal(observed.length, 0);
});
