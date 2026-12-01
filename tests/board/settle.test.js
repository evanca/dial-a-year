// No pin on the wide board covers another (src/board/settle.js): a paper
// taller than its seat allows pushes the one under it down, is lifted, and
// only then gives up some of its photo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAP, TOUCH, settle } from '../../src/board/settle.js';

// The laptop cork, with fit.js's margin already taken off.
const FRAME = { left: 40, right: 1220, top: 100, bottom: 700 };
const box = (left, top, width, height, extra = {}) => ({ left, right: left + width, top, bottom: top + height, ...extra });
const placed = (boxes, result) => boxes.map((b, i) => ({
  ...b, left: b.left + result[i].dx, right: b.right + result[i].dx,
  top: b.top + result[i].dy, bottom: b.bottom + result[i].dy - result[i].trim,
}));
// Pairs that share columns and overlap by more than TOUCH, as the audit counts.
function overlaps(boxes) {
  const hits = [];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i]; const b = boxes[j];
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (w > TOUCH && h > TOUCH) hits.push([i, j]);
  }
  return hits;
}
const inFrame = (boxes) => boxes.every((b) => b.top >= FRAME.top - 0.01 && b.bottom <= FRAME.bottom + 0.01
  && b.left >= FRAME.left - 0.01 && b.right <= FRAME.right + 0.01);

test('papers that do not overlap stay on their seats', () => {
  const boxes = [box(700, 130, 200, 250), box(700, 400, 150, 250), box(100, 130, 200, 560)];
  assert.deepEqual(settle(boxes, FRAME), boxes.map(() => ({ dx: 0, dy: 0, trim: 0 })));
});

test('papers side by side never move each other, however tall', () => {
  const boxes = [box(100, 130, 200, 500), box(320, 140, 200, 500)];
  assert.deepEqual(settle(boxes, FRAME), [{ dx: 0, dy: 0, trim: 0 }, { dx: 0, dy: 0, trim: 0 }]);
});

test('a touch within TOUCH px is not an overlap', () => {
  const boxes = [box(700, 130, 200, 300), box(700, 430 + GAP - TOUCH, 150, 200)];
  assert.deepEqual(settle(boxes, FRAME), [{ dx: 0, dy: 0, trim: 0 }, { dx: 0, dy: 0, trim: 0 }]);
});

test('the 1984 World photo over the mystery card: the mystery card moves down into the free room', () => {
  // The World card's tape reaches 420; the mystery card sits at 380 with
  // 150 px of room under it.
  const boxes = [box(770, 130, 200, 290), box(745, 380, 150, 170)];
  const result = settle(boxes, FRAME);
  assert.deepEqual(result[0], { dx: 0, dy: 0, trim: 0 });
  assert.equal(result[1].dy, 420 + GAP - 380);
  assert.deepEqual(overlaps(placed(boxes, result)), []);
});

test('with no room below, the upper paper is lifted, never above the frame', () => {
  const boxes = [box(700, 140, 200, 330), box(700, 440, 150, 260)];
  const result = settle(boxes, FRAME);
  assert.equal(result[1].dy, 0);
  assert.equal(result[0].dy, -(470 + GAP - 440));
  const after = placed(boxes, result);
  assert.deepEqual(overlaps(after), []);
  assert.ok(inFrame(after));
});

test('with no room at all, the rest comes off the upper paper\'s photo', () => {
  const boxes = [box(700, 100, 200, 380, { trimmable: 100 }), box(700, 440, 150, 260)];
  const result = settle(boxes, FRAME);
  assert.deepEqual(result, [{ dx: 0, dy: 0, trim: 480 + GAP - 440 }, { dx: 0, dy: 0, trim: 0 }]);
  assert.deepEqual(overlaps(placed(boxes, result)), []);
});

test('when the upper paper has no photo to give, the lower one gives photo height and moves down', () => {
  // The 1946 78 sleeve over the Keynes pile, which already reaches the frame.
  const boxes = [box(320, 100, 260, 290), box(380, 360, 220, 340, { trimmable: 80 })];
  const result = settle(boxes, FRAME);
  assert.equal(result[0].trim, 0);
  assert.equal(result[1].trim, 390 + GAP - 360);
  assert.equal(result[1].dy, 390 + GAP - 360);
  const after = placed(boxes, result);
  assert.deepEqual(overlaps(after), []);
  assert.ok(inFrame(after));
});

test('a photo is never cut by more than its trimmable px', () => {
  const boxes = [box(700, 100, 200, 450, { trimmable: 30 }), box(700, 440, 150, 260)];
  const [upper] = settle(boxes, FRAME);
  assert.equal(upper.trim, 30);
});

test('papers side by side that overlap are pulled apart sideways, not down', () => {
  // The mystery card's wide tape runs under the envelope beside it.
  const mystery = box(780, 420, 180, 200);
  const envelope = box(915, 380, 180, 260, { movable: false });
  const result = settle([mystery, envelope], FRAME);
  assert.equal(result[0].dy, 0);
  assert.equal(result[0].dx, -(960 + GAP - 915));
  assert.deepEqual(result[1], { dx: 0, dy: 0, trim: 0 });
});

test('a paper past the right edge is brought back, never past the left one', () => {
  const [wide, narrow] = settle([box(100, 150, 1200, 100), box(1100, 400, 200, 100)], FRAME);
  assert.equal(wide.dx, -(100 - FRAME.left));
  assert.equal(narrow.dx, -(1300 - FRAME.right));
});

test('the year card and the envelope only block: the pin moves instead', () => {
  const year = box(30, 130, 200, 200, { movable: false });
  const pin = box(40, 300, 180, 200);
  const result = settle([year, pin], FRAME);
  assert.deepEqual(result[0], { dx: 0, dy: 0, trim: 0 });
  assert.equal(result[1].dy, 330 + GAP - 300);
});

test('a pushed paper never runs into the paper under it', () => {
  // A column of three: the top one grows, the middle one has only 20 px
  // before the bottom one, so the top one is lifted for the rest.
  const boxes = [box(500, 150, 200, 200), box(500, 330, 200, 150), box(500, 500, 200, 200)];
  const after = placed(boxes, settle(boxes, FRAME));
  assert.deepEqual(overlaps(after), []);
  assert.ok(inFrame(after));
  assert.ok(after[1].bottom + GAP <= after[2].top + 0.01);
});

test('a paper past the frame is first lifted into it, then cleared of its neighbours', () => {
  const boxes = [box(300, 120, 200, 300), box(300, 520, 200, 260)];
  const after = placed(boxes, settle(boxes, FRAME));
  assert.ok(inFrame(after));
  assert.deepEqual(overlaps(after), []);
});

test('every composed seat of a crowded board settles with no overlap when the room exists', () => {
  // Seven papers at the laptop's seven seats, each 20% taller than nominal.
  const W = 1184; const H = 600;
  const seats = [[23, 8], [3, 68], [50, 5], [65, 6], [23, 54], [42, 53], [63, 58]];
  const size = [[23, 40], [15, 26], [11.5, 21], [16.5, 29], [15, 27], [16, 28], [12.5, 22]];
  const boxes = seats.map(([x, y], i) => box(FRAME.left + x * W / 100, FRAME.top + y * H / 100, size[i][0] * W / 100,
    size[i][1] * 6.3 * 1.2, { trimmable: 40 }));
  const after = placed(boxes, settle(boxes, FRAME));
  assert.deepEqual(overlaps(after), []);
  assert.ok(inFrame(after));
});
