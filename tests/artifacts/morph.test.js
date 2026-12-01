// The maths of the pin-to-panel morph (src/artifacts/morph.js): one shared
// path (FLIP deltas for both layers), the size rule (the paper fits inside
// the hero: width matched, or height for a taller paper), the tilt, and the
// cross-fade curve.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FADE, centre, crossfade, degrees, fadeFrames, fitOf, pathFrames, poseAt } from '../../src/artifacts/morph.js';

const PIN = { box: { left: 100, top: 400, width: 200, height: 150 }, tilt: -3 };
const HERO = { box: { left: 700, top: 100, width: 300, height: 500 }, tilt: 2 };
// A long receipt list against a short receipt: the paper is the taller shape.
const LIST = { box: { left: 20, top: 300, width: 100, height: 400 }, tilt: 1 };

// Where a layer with layout box `own` is drawn by a keyframe: its centre,
// size and tilt (transform-origin at the centre).
function drawn(own, frame) {
  const [dx, dy] = frame.translate.split(' ').map(parseFloat);
  const c = centre(own);
  const s = Number(frame.scale);
  return { x: c.x + dx, y: c.y + dy, width: own.width * s, height: own.height * s, tilt: parseFloat(frame.rotate) };
}
const near = (a, b) => Object.keys(b).forEach((k) => assert.ok(Math.abs(a[k] - b[k]) < 0.01, `${k}: ${a[k]} vs ${b[k]}`));
const between = (own, [a, b], p) => {
  const [s, e] = [drawn(own, a), drawn(own, b)];
  return Object.fromEntries(Object.keys(s).map((k) => [k, s[k] + (e[k] - s[k]) * p]));
};

test('fitOf: the paper fits inside the hero, by width or, for a taller paper, by height', () => {
  assert.equal(fitOf(PIN.box, HERO.box), 1.5, 'width matched: 200 → 300');
  assert.equal(fitOf(LIST.box, HERO.box), 1.25, 'height matched: 400 → 500');
  assert.equal(fitOf({ width: 0, height: 0 }, HERO.box), 1, 'no size: stays 1');
});

test('poseAt blends centre and tilt straight, and the paper scale from 1 to the fit', () => {
  near(poseAt(PIN, HERO, 0), { x: 200, y: 475, tilt: -3, s: 1 });
  near(poseAt(PIN, HERO, 1), { x: 850, y: 350, tilt: 2, s: 1.5 });
  near(poseAt(PIN, HERO, 0.5), { x: 525, y: 412.5, tilt: -0.5, s: 1.25 });
});

test('the copy starts exactly as the pin and the hero ends exactly as itself (FLIP ends)', () => {
  assert.deepEqual(pathFrames('copy', PIN, HERO)[0], { translate: '0px 0px', rotate: '-3deg', scale: '1' });
  assert.deepEqual(pathFrames('hero', PIN, HERO)[1], { translate: '0px 0px', rotate: '2deg', scale: '1' });
});

test('the hero starts on the pin (inverse FLIP) and the copy ends on the hero, width matched', () => {
  near(drawn(HERO.box, pathFrames('hero', PIN, HERO)[0]), { x: 200, y: 475, width: 200, tilt: -3 });
  near(drawn(PIN.box, pathFrames('copy', PIN, HERO)[1]), { x: 850, y: 350, width: 300, tilt: 2 });
});

test('a taller paper is matched by height, so it never outgrows the hero', () => {
  near(drawn(LIST.box, pathFrames('copy', LIST, HERO)[1]), { x: 850, y: 350, height: 500 });
  assert.ok(drawn(LIST.box, pathFrames('copy', LIST, HERO)[1]).width <= 300);
  near(drawn(HERO.box, pathFrames('hero', LIST, HERO)[0]), { x: 70, y: 500, height: 400 });
});

test('both layers share centre, tilt and size relation at every point between the ends', () => {
  for (const paper of [PIN, LIST]) {
    const copy = pathFrames('copy', paper, HERO);
    const hero = pathFrames('hero', paper, HERO);
    const fit = fitOf(paper.box, HERO.box);
    for (const p of [0.1, 0.37, 0.5, 0.82]) {
      const c = between(paper.box, copy, p);
      const h = between(HERO.box, hero, p);
      near(c, { x: h.x, y: h.y, tilt: h.tilt });
      assert.ok(Math.abs(c.width / h.width - (paper.box.width * fit) / HERO.box.width) < 1e-4, `width relation at ${p}`);
      assert.ok(c.width <= h.width + 0.01 && c.height <= h.height + 0.01, `the paper inside the hero at ${p}`);
    }
  }
});

test('degrees reads computed rotate values, and none is 0', () => {
  assert.equal(degrees('-2.4deg'), -2.4);
  assert.equal(degrees('z 3deg'), 3);
  assert.ok(Math.abs(degrees(`${Math.PI / 2}rad`) - 90) < 1e-9);
  assert.equal(degrees('0.25turn'), 90);
  assert.equal(degrees('none'), 0);
  assert.equal(degrees(undefined), 0);
});

test('the cross-fade: copy fully up at the start, hero fully up at the end, never both low', () => {
  assert.deepEqual(crossfade(0), { hero: 0, copy: 1 });
  assert.deepEqual(crossfade(1), { hero: 1, copy: 0 });
  for (let t = 0; t <= 1; t += 0.01) {
    const { hero, copy } = crossfade(t);
    assert.ok(hero + copy >= 1 - 1e-9, `sum at ${t.toFixed(2)}: ${hero + copy}`);
    assert.ok(Math.max(hero, copy) >= 0.5, `one layer at least half up at ${t.toFixed(2)}`);
  }
  // Over the middle of the flight: the hero starts after the first quarter
  // and the copy is gone before the last fifth.
  assert.ok(FADE.hero[0] >= 0.25 && FADE.copy[1] <= 0.8);
  assert.ok(FADE.copy[0] < FADE.hero[1], 'the two fades overlap');
});

test('fadeFrames puts that curve on keyframe offsets', () => {
  assert.deepEqual(fadeFrames('hero'), [{ opacity: 0, offset: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1, offset: 0.6 }, { opacity: 1, offset: 1 }]);
  assert.deepEqual(fadeFrames('copy'), [{ opacity: 1, offset: 0 }, { opacity: 1, offset: 0.45 }, { opacity: 0, offset: 0.75 }, { opacity: 0, offset: 1 }]);
});
