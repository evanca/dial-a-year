import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCameraDirector, createMotionPreference, planMotion, poseFor, SHOTS } from '../../src/motion/index.js';

function fakeMedia(matches) {
  const listeners = new Set();
  const media = {
    matches,
    addEventListener: (_, fn) => listeners.add(fn),
    removeEventListener: (_, fn) => listeners.delete(fn),
    flip(value) {
      media.matches = value;
      for (const fn of listeners) fn();
    },
  };
  return media;
}

test('follows the OS setting until the in-app toggle overrides it', () => {
  const media = fakeMedia(false);
  const preference = createMotionPreference({ matchMedia: () => media });
  const changes = [];
  preference.subscribe((value) => changes.push(value));

  media.flip(true);
  preference.setOverride(false);
  media.flip(false);
  preference.setOverride(null);

  assert.equal(preference.reduced, false);
  assert.deepEqual(changes, [true, false]);
});

test('a motion without a declared fallback is refused', () => {
  assert.throws(() => planMotion({ duration: 500, ease: 'out' }, false), /reduced-motion fallback/);
});

test('each fallback kind becomes a cut, a fade or a shorter move', () => {
  assert.deepEqual(planMotion({ duration: 900, ease: 'out', reduced: 'cut' }, true), { kind: 'cut' });
  assert.deepEqual(planMotion({ duration: 900, ease: 'out', reduced: 'fade' }, true), { kind: 'fade', duration: 300 });
  assert.deepEqual(planMotion({ duration: 900, ease: 'out', reduced: { duration: 200 } }, true), {
    kind: 'animate',
    duration: 200,
    ease: 'out',
  });
  assert.deepEqual(planMotion({ duration: 900, ease: 'out', reduced: 'cut' }, false), {
    kind: 'animate',
    duration: 900,
    ease: 'out',
  });
});

test('with reduced motion a camera move cuts straight to the new shot', () => {
  const preference = createMotionPreference({ matchMedia: () => fakeMedia(true) });
  const director = createCameraDirector({ preference, initialShot: 'S01_desk', aspect: 16 / 9 });

  director.goTo('S03_dial', { now: 0 });

  assert.equal(director.moving, false);
  assert.deepEqual([...director.pose], poseFor(SHOTS.S03_dial, 16 / 9));
});

test('a fade fallback cuts only when the overlay says the screen is covered', () => {
  const preference = createMotionPreference({ matchMedia: () => fakeMedia(true) });
  const fades = [];
  const director = createCameraDirector({
    preference,
    initialShot: 'S06_tunnel_entry',
    onFade: (fade) => fades.push(fade),
  });
  const start = [...director.pose];

  director.goTo('S07_board', { now: 0, reduced: 'fade', fadeDuration: 450 });
  assert.equal(fades[0].duration, 450);
  assert.deepEqual([...director.pose], start, 'cut before the screen was covered');

  fades[0].cut();
  assert.deepEqual([...director.pose], poseFor(SHOTS.S07_board, 1));
});

test('a stale fade finishing after a newer move does not cut to its old shot', () => {
  const preference = createMotionPreference({ matchMedia: () => fakeMedia(true) });
  const fades = [];
  const director = createCameraDirector({ preference, initialShot: 'S01_desk', onFade: (fade) => fades.push(fade) });

  director.goTo('S07_board', { now: 0, reduced: 'fade' });
  director.goTo('S03_dial', { now: 10 });
  fades[0].cut();

  assert.deepEqual([...director.pose], poseFor(SHOTS.S03_dial, 1));
});

test('switching reduced motion on mid-glide finishes the move at once', () => {
  const media = fakeMedia(false);
  const preference = createMotionPreference({ matchMedia: () => media });
  const director = createCameraDirector({ preference, initialShot: 'S01_desk' });
  director.goTo('S03_dial', { now: 0 });
  director.update(300);

  preference.setOverride(true);

  assert.equal(director.moving, false);
  assert.deepEqual([...director.pose], poseFor(SHOTS.S03_dial, 1));
});

test('without reduced motion the same move glides', () => {
  const preference = createMotionPreference({ matchMedia: () => fakeMedia(false) });
  const director = createCameraDirector({ preference, initialShot: 'S01_desk' });

  director.goTo('S03_dial', { now: 0 });
  director.update(700);

  assert.equal(director.moving, true);
  assert.notDeepEqual([...director.pose], poseFor(SHOTS.S03_dial, 1));
});

test('a bad aspect ratio is refused and leaves the director usable', () => {
  const director = createCameraDirector({ initialShot: 'S01_desk', aspect: 16 / 9 });

  assert.throws(() => director.setAspect(0, { now: 0 }), /Bad aspect/);
  director.goTo('S03_dial', { now: 0, reduced: 'cut' });
  director.update(5000);

  assert.deepEqual([...director.pose], poseFor(SHOTS.S03_dial, 16 / 9));
});

test('rapid shot changes through the director never jump between frames', () => {
  const director = createCameraDirector({ initialShot: 'S01_desk', aspect: 16 / 9 });
  const [ax, ay, az] = poseFor(SHOTS.S01_desk, 16 / 9);
  const [bx, by, bz] = poseFor(SHOTS.S03_dial, 16 / 9);
  // Peak speed of one clean move (smootherstep: 1.875 × distance / duration).
  const cleanPeak = (1.875 * Math.hypot(ax - bx, ay - by, az - bz)) / 1400;
  const shots = ['S03_dial', 'S01_desk'];
  let previous = [...director.pose];
  let fastest = 0;
  for (let now = 0, click = 0; now < 5000; now += 16) {
    if (now % 112 === 0 && click < 20) director.goTo(shots[click++ % 2], { now });
    director.update(now);
    const [x, y, z] = director.pose;
    fastest = Math.max(fastest, Math.hypot(x - previous[0], y - previous[1], z - previous[2]) / 16);
    previous = [...director.pose];
  }

  assert.ok(fastest <= cleanPeak * 1.5, `fastest ${fastest.toFixed(4)} vs clean peak ${cleanPeak.toFixed(4)}`);
});
