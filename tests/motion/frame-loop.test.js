import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFrameLoop, createTween } from '../../src/motion/index.js';

// A fake browser: manual clock, manual frames, a hideable document.
function fakeBrowser() {
  let time = 0;
  let queued = null;
  const listeners = new Set();
  const doc = {
    hidden: false,
    addEventListener: (_, fn) => listeners.add(fn),
    removeEventListener: (_, fn) => listeners.delete(fn),
  };
  return {
    doc,
    clock: () => time,
    raf: (fn) => ((queued = fn), 1),
    caf: () => (queued = null),
    advance(ms) {
      time += ms;
    },
    frame() {
      const fn = queued;
      queued = null;
      fn?.(time);
      return Boolean(fn);
    },
    setHidden(hidden) {
      doc.hidden = hidden;
      for (const fn of listeners) fn();
    },
  };
}

test('an idle scene draws nothing until something changes', () => {
  const browser = fakeBrowser();
  const loop = createFrameLoop({ render: () => {}, ...browser });

  for (let i = 0; i < 10; i++) browser.frame();
  assert.equal(loop.frames, 0);

  loop.request();
  browser.frame();
  browser.frame();
  assert.equal(loop.frames, 1);
  assert.equal(loop.idle, true);
});

test('draws every frame while a move runs, then goes idle', () => {
  const browser = fakeBrowser();
  const loop = createFrameLoop({ render: () => {}, ...browser });
  const tween = createTween([0]);
  tween.to([1], { now: loop.now(), duration: 100 });
  loop.add((now) => tween.update(now));

  while (browser.frame()) browser.advance(16);

  assert.equal(tween.value[0], 1);
  assert.equal(loop.frames, 8);
  assert.equal(loop.idle, true);
});

test('a hidden tab stops drawing and freezes motion time', () => {
  const browser = fakeBrowser();
  const loop = createFrameLoop({ render: () => {}, ...browser });
  const tween = createTween([0]);
  tween.to([10], { now: loop.now(), duration: 1000 });
  loop.add((now) => tween.update(now));
  browser.advance(500);
  browser.frame();
  const halfway = tween.value[0];

  browser.setHidden(true);
  browser.advance(60_000);
  assert.equal(browser.frame(), false);

  browser.setHidden(false);
  browser.frame();
  assert.equal(tween.value[0], halfway, 'the move resumed where it was, not at the end');
});

test('an animation started during a frame keeps the loop running', () => {
  const browser = fakeBrowser();
  const loop = createFrameLoop({ render: () => {}, ...browser });
  let late = 0;
  loop.add(() => {
    loop.add(() => ++late < 3);
    return false;
  });

  while (browser.frame()) browser.advance(16);

  assert.equal(late, 3);
  assert.equal(loop.idle, true);
});

test('a throwing animation is dropped and reported, and the others keep moving', () => {
  const browser = fakeBrowser();
  const errors = [];
  const loop = createFrameLoop({ render: () => {}, onError: (error) => errors.push(error.message), ...browser });
  let ticks = 0;
  loop.add(() => {
    throw new Error('broken effect');
  });
  loop.add(() => ++ticks < 4);

  while (browser.frame()) browser.advance(16);

  assert.equal(ticks, 4);
  assert.deepEqual(errors, ['broken effect']);
});

test('after dispose nothing is scheduled again', () => {
  const browser = fakeBrowser();
  const loop = createFrameLoop({ render: () => {}, ...browser });
  loop.dispose();

  loop.request();
  loop.add(() => true);

  assert.equal(browser.frame(), false);
});

test('a frame whose render throws is reported and the move still finishes', () => {
  const browser = fakeBrowser();
  const errors = [];
  let calls = 0;
  const render = () => {
    if (++calls === 2) throw new Error('lost frame');
  };
  const loop = createFrameLoop({ render, onError: (error) => errors.push(error.message), ...browser });
  let ticks = 0;
  loop.add(() => ++ticks < 4);

  while (browser.frame()) browser.advance(16);

  assert.deepEqual(errors, ['lost frame']);
  assert.equal(ticks, 4);
});
