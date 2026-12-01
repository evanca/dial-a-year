// A card whose picture is not mirrored (no free licence, over the cap, a
// failed fetch) or fails to load shows the designed no-photo print with the
// person's monogram, never an empty black frame (src/artifacts/no-photo.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { initials } from '../../src/artifacts/format.js';
import { front } from '../../src/artifacts/fronts.js';
import { keepLostImagesDesigned, noPhoto } from '../../src/artifacts/no-photo.js';
import { byClass, findAll } from '../../src/artifacts/tree.js';
import { faceFor } from '../../src/board/faces.js';
import { skinFor } from '../../src/board/skin.js';

const ready = { state: 'ready', kind: null, reason: null, card: {} };
const mark = (tree) => findAll(tree, byClass('no-photo__mark')).map(([, p]) => p['data-initials']);

test('initials: first and last name, particles, suffixes and brackets skipped', () => {
  assert.equal(initials('Nikola Tesla'), 'NT');
  assert.equal(initials('Marilyn Monroe'), 'MM');
  assert.equal(initials('Martin Luther King Jr.'), 'MK');
  assert.equal(initials('Ludwig van Beethoven'), 'LB');
  assert.equal(initials('Pelé'), 'P');
  assert.equal(initials('Prince (musician)'), 'P');
  assert.equal(initials('Édith Piaf'), 'ÉP');
  assert.equal(initials('"Weird Al" Yankovic'), 'WY');
  assert.equal(initials(''), '');
  assert.equal(initials(null), '');
});

test('the no-photo box: decorative, wordless, the monogram only when there is a name', () => {
  const box = noPhoto('print__photo', 'Nikola Tesla');
  assert.deepEqual(box[1], { className: 'print__photo no-photo', 'aria-hidden': 'true' });
  assert.deepEqual(mark(box), ['NT']);
  assert.deepEqual(mark(noPhoto('print__photo')), [], 'a print peeking out under a pile is plain');
});

test('every year\'s people pin with no mirrored images, in its own skin, shows the monogram print', () => {
  const years = readdirSync('data').filter((d) => /^\d{4}$/.test(d)).map(Number);
  assert.equal(years.length, 86);
  for (const year of years) {
    let data;
    try {
      data = JSON.parse(readFileSync(`data/${year}/people.json`, 'utf8'));
    } catch {
      continue; // no people topic: no pin
    }
    const tree = faceFor('people', skinFor(null, year), ready, { year, file: { data, items: {} } });
    const boxes = findAll(tree, byClass('no-photo'));
    assert.ok(boxes.length >= 1, `${year}: no-photo print`);
    assert.equal(findAll(tree, ([tag]) => tag === 'img').length, 0, String(year));
    assert.equal(mark(tree).length, 1, `${year}: the hero's monogram`);
    assert.match(mark(tree)[0], /^\p{Lu}{1,2}$/u, `${year}: ${mark(tree)[0]}`);
  }
});

test('the panel polaroid with no picture is the same print', () => {
  const person = { id: 'wd-q1', title: 'Richard Feynman', quality: 'verified', date: '1988-02-15', sources: [] };
  assert.deepEqual(mark(front('people', person, { hero: true, image: null })), ['RF']);
  const withImage = front('people', person, { hero: true, image: { src: '/media/1988/wd-q1.jpg', alt: '' } });
  assert.equal(findAll(withImage, byClass('polaroid-photo'))[0][1]['data-initials'], 'RF', 'kept for a failed load');
});

// A minimal img in its photo box, for the load-failure swap.
function photoBox(initialsAttr) {
  const listeners = {};
  const box = {
    className: 'print__photo', dataset: initialsAttr ? { initials: initialsAttr } : {}, attrs: {}, children: [],
    classList: { add(c) { box.className += ` ${c}`; } },
    setAttribute(k, v) { box.attrs[k] = v; },
    replaceChildren(...kids) { box.children = kids; },
    ownerDocument: {
      createElement: (tag) => ({ tag, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } }),
    },
  };
  const img = { parentElement: box, addEventListener: (type, fn) => (listeners[type] = fn) };
  box.children = [img];
  return { root: { querySelectorAll: () => [img] }, box, fail: () => listeners.error() };
}

test('an image that fails to load becomes the no-photo print, keeping the monogram', () => {
  const named = photoBox('NT');
  keepLostImagesDesigned(named.root);
  named.fail();
  assert.equal(named.box.className, 'print__photo no-photo');
  assert.equal(named.box.attrs['aria-hidden'], 'true');
  assert.equal(named.box.children.length, 1);
  assert.equal(named.box.children[0].className, 'no-photo__mark');
  assert.equal(named.box.children[0].attrs['data-initials'], 'NT');

  const plain = photoBox(null);
  keepLostImagesDesigned(plain.root);
  plain.fail();
  assert.equal(plain.box.className, 'print__photo no-photo');
  assert.equal(plain.box.children.length, 0);
});

test('a poster that fails on a drawn case cover (data-lost="art") only drops the image: the drawn cover stays', () => {
  const art = photoBox(null);
  art.box.dataset.lost = 'art';
  let removed = false;
  art.box.children[0].remove = () => { removed = true; };
  keepLostImagesDesigned(art.root);
  art.fail();
  assert.ok(removed, 'the <img> is gone');
  assert.equal(art.box.className, 'print__photo', 'no no-photo print over the drawn cover');
  assert.equal(art.box.attrs['aria-hidden'], undefined);
});

test('the no-photo print is light in every skin and the panel: no dark frame is left', () => {
  const css = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
  const board = ['pins.css', 'objects.css', 'objects-paper.css', 'objects-kodachrome.css', 'objects-mixtape.css', 'objects-printout.css']
    .map((f) => css(`../../src/board/${f}`)).join('\n');
  const panel = css('../../app/main/artifact-objects.css');
  for (const text of [board, panel]) {
    assert.doesNotMatch(text, /is-lost/, 'the old dark frame is gone');
    assert.match(text, /content: attr\(data-initials\)/);
    // div.no-photo outranks each skin's dark `.x__photo { background }`, which loads later.
    assert.match(text, /div\.no-photo \{/);
  }
  for (const photo of ['instant__photo', 'print__photo', 'k-print__photo', 'dprint__photo', 'inkjet__photo']) {
    const rule = board.match(new RegExp(`\\.${photo}\\.no-photo \\{([^}]*)\\}`));
    assert.ok(rule, `${photo} has its no-photo tint`);
    // Light paper: the print's ground has a luma over 60%.
    const bg = /--np-bg: #([0-9a-f]{6})/.exec(rule[1])[1];
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(bg.slice(i, i + 2), 16) / 255);
    assert.ok(0.2126 * r + 0.7152 * g + 0.0722 * b > 0.6, `${photo}: ${bg}`);
  }
});
