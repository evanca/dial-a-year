// The wide board's seats (src/board/seats.js) for 4, 5, 6 and 7 pins: every
// combination of topics fits on the board without two papers overlapping,
// and none covers the year card or the envelope. Sizes come from layout.css.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SEATS, placePins, seatsFor } from '../../src/board/seats.js';
import { SLOTS } from '../../src/board/slots.js';

const css = readFileSync(new URL('../../src/board/layout.css', import.meta.url), 'utf8');
const wide = css.slice(css.indexOf('---------- Wide'), css.indexOf('---------- Tall'));

// { slot: { x, y, w, h } } from the wide block's `.slot--name { --w: …; }` rules.
function sizes() {
  const out = {};
  for (const m of wide.matchAll(/\.slot--(\w+)\s*\{([^}]*)\}/g)) {
    const v = Object.fromEntries([...m[2].matchAll(/--(\w)\s*:\s*([\d.]+)/g)].map(([, k, n]) => [k, Number(n)]));
    out[m[1]] = v;
  }
  return out;
}

const SIZE = sizes();
const box = ([x, y], { w, h }) => ({ x, y, w, h });
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const YEAR = box([SIZE.year.x, SIZE.year.y], SIZE.year);
const SHARE = box([SIZE.share.x, SIZE.share.y], SIZE.share);

function* subsets(list, k, start = 0, picked = []) {
  if (picked.length === k) yield picked;
  else for (let i = start; i < list.length; i++) yield* subsets(list, k, i + 1, [...picked, list[i]]);
}

test('layout.css gives every pin a size and leaves its place to seats.js', () => {
  for (const { slot } of SLOTS) {
    assert.ok(SIZE[slot]?.w > 0 && SIZE[slot]?.h > 0, slot);
    assert.equal(SIZE[slot].x, undefined, `${slot} has no fixed --x`);
  }
  assert.equal(SIZE.notice, undefined, 'no notice slot');
});

test('seven pins sit where the mock put them', () => {
  const at = Object.fromEntries(SLOTS.map((s, i) => [s.topic, SEATS[7][i]]));
  assert.deepEqual(at, { music: [23, 8], news: [3, 68], movies: [50, 5], events: [65, 6], prices: [23, 54], people: [42, 53], mystery: [63, 58] });
});

for (const count of [4, 5, 6, 7]) {
  test(`${count} pins: every combination fits, with no overlap and clear of the year card and envelope`, () => {
    assert.equal(seatsFor(count).length, count);
    let checked = 0;
    for (const picked of subsets(SLOTS, count)) {
      const boxes = picked.map((s, i) => ({ slot: s.slot, ...box(seatsFor(count)[i], SIZE[s.slot]) }));
      for (const b of boxes) {
        assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= 100 && b.y + b.h <= 100, `${count}: ${b.slot} inside the board`);
        assert.ok(!overlap(b, YEAR), `${count}: ${b.slot} clear of the year card`);
        assert.ok(!overlap(b, SHARE), `${count}: ${b.slot} clear of the envelope`);
      }
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          assert.ok(!overlap(boxes[i], boxes[j]), `${count}: ${boxes[i].slot} and ${boxes[j].slot} overlap (${picked.map((s) => s.slot)})`);
        }
      }
      checked++;
    }
    assert.ok(checked > 0);
  });
}

test('fewer than four use the first seats of four; placePins writes --x and --y', () => {
  assert.deepEqual(seatsFor(2), SEATS[4].slice(0, 2));
  assert.deepEqual(seatsFor(0), []);
  const lis = [0, 1, 2, 3, 4].map(() => {
    const style = { setProperty: (k, v) => (style[k] = v) };
    return { style, dataset: {} };
  });
  placePins(lis);
  assert.deepEqual(lis.map((li) => [li.style['--x'], li.style['--y']]), SEATS[5].map(([x, y]) => [String(x), String(y)]));
  assert.deepEqual(lis.map((li) => li.dataset.seatY), SEATS[5].map(([, y]) => String(y)), 'the seat is kept for fit.js');
  assert.deepEqual(lis.map((li) => li.dataset.row), ['top', 'bottom', 'top', 'bottom', 'bottom'], 'the top row is drawn over the bottom row');
  assert.match(css, /\.slot\[data-row="top"\] \{ z-index: 3; \}/);
});
