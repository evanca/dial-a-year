// Every pin on the wide board stays inside the frame, its tape included
// (src/board/fit.js): a paper taller than the room under its seat is lifted
// just enough, and never above the top of the cork.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MARGIN, MIN_TEXT_SCALE, createFit, fitText, fittedSize } from '../../src/board/fit.js';
import { settle } from '../../src/board/settle.js';
import { SEATS } from '../../src/board/seats.js';

// The 1280×800 laptop board: cork from y=95 to y=720 (625 px).
const CORK = { top: 95, height: 625 };

// One paper alone on that cork (settle.js), x from 100 to 300.
const FRAME = { top: CORK.top, bottom: CORK.top + CORK.height - MARGIN };
const alone = (top, bottom, frame = FRAME) => settle([{ left: 100, right: 300, top, bottom }], frame)[0];

test('a paper that fits stays on its seat', () => {
  assert.equal(alone(432, 600).dy, 0);
  assert.equal(alone(432, 720 - MARGIN).dy, 0);
});

test('a paper running past the frame is lifted by its overflow, tape included', () => {
  // The 1985 receipt: seat 54% (y≈432), tape down to y≈800.
  assert.equal(alone(432, 800).dy, -(800 - (720 - MARGIN)));
});

test('never above the top of the cork', () => {
  assert.equal(alone(160, 5000).dy, -(160 - CORK.top));
});

// A stub wide board: each pin is `height` px tall with a 30 px tape below,
// and moves with its --y like the real `top: calc(var(--y) * 1%)`.
function stubBoard(heights, seats) {
  const props = (init) => {
    const map = new Map(Object.entries(init));
    return { getPropertyValue: (k) => map.get(k) ?? '', setProperty: (k, v) => map.set(k, v) };
  };
  const yPx = (li) => CORK.top + (Number(li.style.getPropertyValue('--y')) / 100) * CORK.height;
  const lis = heights.map((h, i) => {
    const li = { dataset: { seatY: String(seats[i][1]) }, style: props({ '--y': String(seats[i][1]) }) };
    li.getBoundingClientRect = () => ({ top: yPx(li), bottom: yPx(li) + h });
    li.querySelectorAll = () => [{ getBoundingClientRect: () => ({ bottom: yPx(li) + h + 30 }) }];
    return li;
  });
  let queued = null;
  const win = {
    getComputedStyle: () => ({ position: 'absolute' }),
    requestAnimationFrame: (fn) => (queued = fn),
  };
  const cork = { getBoundingClientRect: () => ({ top: CORK.top, height: CORK.height, bottom: CORK.top + CORK.height }) };
  const fit = createFit({ cork, list: () => lis, win });
  const run = () => {
    fit.update();
    queued?.();
    queued = null;
  };
  const inside = () => lis.every((li) => li.querySelectorAll()[0].getBoundingClientRect().bottom <= CORK.top + CORK.height - MARGIN + 1
    && li.getBoundingClientRect().top >= CORK.top);
  return { lis, run, inside };
}

for (const count of [4, 5, 6, 7]) {
  test(`${count} pins: the tallest papers and their tapes end inside the frame`, () => {
    // Every paper as tall as the 1985 receipt (≈ 340 px at this size).
    const board = stubBoard(Array(count).fill(340), SEATS[count]);
    board.run();
    assert.ok(board.inside(), board.lis.map((li) => li.style.getPropertyValue('--y')).join());
    // Measuring again where they now sit changes nothing.
    const before = board.lis.map((li) => li.style.getPropertyValue('--y'));
    board.run();
    assert.deepEqual(board.lis.map((li) => li.style.getPropertyValue('--y')), before);
  });
}

test('a paper that shrinks goes back down to its seat', () => {
  const heights = [340];
  const board = stubBoard(heights, [[23, 54]]);
  board.run();
  assert.notEqual(board.lis[0].style.getPropertyValue('--y'), '54');
  board.lis[0].getBoundingClientRect = () => ({ top: 0, bottom: CORK.top + 0.54 * CORK.height + 100 });
  board.lis[0].querySelectorAll = () => [];
  board.run();
  assert.equal(board.lis[0].style.getPropertyValue('--y'), '54');
});

test('the tall and phone layouts (no absolute slots) and a DOM without layout are left alone', () => {
  const board = stubBoard([340], [[23, 54]]);
  const lis = board.lis;
  const fit = createFit({ cork: { getBoundingClientRect: () => ({ top: 95, height: 625 }) }, list: () => lis,
    win: { getComputedStyle: () => ({ position: 'static' }), requestAnimationFrame: (fn) => fn() } });
  fit.update();
  assert.equal(lis[0].style.getPropertyValue('--y'), '54');
  const none = createFit({ cork: {}, list: () => lis, win: {} });
  none.update();
  none.destroy();
  assert.equal(lis[0].style.getPropertyValue('--y'), '54');
});

// The 1280×800 laptop board's cork, sideways: x=48 to x=1232 (1184 px).
const WIDE = { ...FRAME, left: 48 + MARGIN, right: 1232 - MARGIN };
const across = (left, right) => settle([{ left, right, top: 200, bottom: 300 }], WIDE)[0].dx;

test('a pin inside the cork keeps its seat sideways', () => {
  assert.equal(across(100, 300), 0);
});

test('a pin (or its horror stamp or tape) past the left edge is pushed right just enough', () => {
  // The 1943 movies ticket at x=4%: its horror stamp hangs 17 px past the paper.
  assert.equal(across(40, 200), 48 + MARGIN - 40);
});

test('a pin past the right edge is pushed left, but never out at the left', () => {
  assert.equal(across(1000, 1260), -(1260 - (1232 - MARGIN)));
  // Wider than the cork: its left edge stays in.
  assert.equal(across(48, 1400), MARGIN);
});

test('fittedSize: a line wider than its box is set smaller in proportion, never under the floor', () => {
  assert.equal(fittedSize(24, 100, 120), 24, 'fits: unchanged');
  assert.equal(fittedSize(24, 150, 104), 16.5, '"Frankenstein" at 24 px on a 104 px ticket');
  assert.equal(fittedSize(24, 400, 100), 24 * MIN_TEXT_SCALE);
  assert.equal(fittedSize(12, 400, 100, 24), 24 * MIN_TEXT_SCALE, 'the floor is from the line\'s own size');
});

// A stub line whose width grows with its font size, like a word that does
// not break: `words` px per px of font, in a box `box` px wide.
function stubLine(fontPx, perPx, box) {
  const style = new Map();
  const classes = new Set();
  const line = {
    style: { getPropertyValue: (k) => style.get(k) ?? '', setProperty: (k, v) => style.set(k, v), removeProperty: (k) => style.delete(k) },
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c) },
    get fontPx() { return parseFloat(style.get('font-size') ?? fontPx); },
    get scrollWidth() { return Math.max(box, this.fontPx * perPx); },
    clientWidth: box,
  };
  const li = { querySelectorAll: (sel) => (sel === '.paper p' ? [line] : []) };
  const win = { getComputedStyle: () => ({ fontSize: `${fontPx}px` }) };
  return { line, li, win, classes };
}

test('fitText: every line of a face ends inside its paper, mid-word cuts never happen', () => {
  // The 1943 ticket title: "Frankenstein" is 6.25 px wide per px of font.
  const title = stubLine(24, 6.25, 104);
  fitText(title.li, title.win);
  assert.ok(title.line.scrollWidth <= title.line.clientWidth + 0.5, `${title.line.fontPx}px`);
  assert.ok(title.line.fontPx >= 24 * MIN_TEXT_SCALE && title.line.fontPx < 24);
  assert.ok(!title.classes.has('is-squeezed'));

  // A line that fits keeps the stylesheet's size.
  const fits = stubLine(15, 4, 104);
  fitText(fits.li, fits.win);
  assert.equal(fits.line.style.getPropertyValue('font-size'), '');

  // Too long even at the floor: it hyphenates instead of being cut.
  const huge = stubLine(24, 20, 104);
  fitText(huge.li, huge.win);
  assert.equal(huge.line.fontPx, 24 * MIN_TEXT_SCALE);
  assert.ok(huge.classes.has('is-squeezed'));
});

test('fitText measures from the stylesheet each time, so a wider paper gets its size back', () => {
  const t = stubLine(24, 6.25, 104);
  fitText(t.li, t.win);
  t.line.clientWidth = 400;
  fitText(t.li, t.win);
  assert.equal(t.line.style.getPropertyValue('font-size'), '');
});

test('the CSS lets a line shrink below its longest word and hyphenates a squeezed one', () => {
  const css = readFileSync(new URL('../../src/board/pins.css', import.meta.url), 'utf8');
  assert.match(css, /\.paper p \{ min-width: 0; \}/);
  assert.match(css, /\.paper p\.is-squeezed \{[^}]*hyphens: auto/);
});

test('createFit moves a pin whose horror stamp hangs past the left frame back inside', () => {
  const map = new Map([['--x', '3'], ['--y', '60']]);
  const xPx = () => 48 + (Number(map.get('--x')) / 100) * 1184;
  const li = {
    dataset: { seatX: '3', seatY: '60' },
    style: { getPropertyValue: (k) => map.get(k) ?? '', setProperty: (k, v) => map.set(k, v) },
    getBoundingClientRect: () => ({ left: xPx(), right: xPx() + 130, top: 400, bottom: 600 }),
    querySelectorAll: (sel) => (sel.includes('.horror-stamp')
      ? [{ getBoundingClientRect: () => ({ left: xPx() - 60, right: xPx(), bottom: 500 }) }] : []),
  };
  let queued = null;
  const fit = createFit({
    cork: { getBoundingClientRect: () => ({ top: 95, height: 625, left: 48, width: 1184 }) },
    list: () => [li],
    win: { getComputedStyle: () => ({ position: 'absolute' }), requestAnimationFrame: (fn) => (queued = fn) },
  });
  fit.update();
  queued();
  assert.ok(xPx() - 60 >= 48 + MARGIN - 1, `stamp at ${xPx() - 60}`);
  assert.equal(map.get('--y'), '60', 'it fits vertically, so it stays');
  queued = null;
  fit.update();
  queued();
  assert.ok(xPx() - 60 >= 48 + MARGIN - 1, 'measuring again keeps it there');
});

test('createFit keeps a pin off the envelope, measured by the paper inside its slot', () => {
  // The envelope's slot has no height of its own; its paper is positioned
  // inside it, 1000..1190 × 380..600. A pin seated at 900..1040 overlaps it.
  const map = new Map([['--x', '72'], ['--y', '50']]);
  const xPx = () => 48 + (Number(map.get('--x')) / 100) * 1184;
  const li = {
    dataset: { seatX: '72', seatY: '50' },
    style: { getPropertyValue: (k) => map.get(k) ?? '', setProperty: (k, v) => map.set(k, v) },
    getBoundingClientRect: () => ({ left: xPx(), right: xPx() + 140, top: 420, bottom: 600 }),
    querySelectorAll: () => [],
  };
  const paper = { getBoundingClientRect: () => ({ left: 1000, right: 1190, top: 380, bottom: 600 }) };
  const envelope = { children: [paper], getBoundingClientRect: () => ({ left: 990, right: 1190, top: 380, bottom: 380 }) };
  let queued = null;
  const fit = createFit({
    cork: { getBoundingClientRect: () => ({ top: 95, height: 625, left: 48, width: 1184 }) },
    list: () => [li],
    fixed: () => [envelope],
    win: { getComputedStyle: () => ({ position: 'absolute' }), requestAnimationFrame: (fn) => (queued = fn) },
  });
  fit.update();
  queued();
  assert.ok(xPx() + 140 <= 1000 + 6, `pin right edge at ${xPx() + 140}`);
});

test('fitText: a clamped title cut off at its last row is set smaller until it shows whole', () => {
  // Three rows of 19 px fit; at 16 px the title needs four (wider text spacing).
  const t = stubLine(16, 1, 200);
  t.line.className = 'drivein__title clamp3';
  t.line.clientHeight = 57;
  Object.defineProperty(t.line, 'scrollHeight', { get() { return Math.ceil(this.fontPx * 4.75); } });
  fitText(t.li, t.win);
  assert.ok(t.line.scrollHeight <= t.line.clientHeight + 1, `${t.line.fontPx}px`);
  assert.ok(t.line.fontPx >= 16 * MIN_TEXT_SCALE);
});

test('fitText: a clamped caption too long even at the floor keeps its own size', () => {
  const t = stubLine(16, 1, 200);
  t.line.className = 'pcback__caption clamp4';
  t.line.clientHeight = 76;
  Object.defineProperty(t.line, 'scrollHeight', { get() { return 400; } });
  fitText(t.li, t.win);
  assert.equal(t.line.style.getPropertyValue('font-size'), '');
});
