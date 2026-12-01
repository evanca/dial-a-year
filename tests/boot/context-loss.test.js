// A lost WebGL context (src/boot/context-loss.js): the browser
// may restore it, and a restore in time keeps the 3D room; with no restore
// within RESTORE_WAIT_MS of the page being visible, the 2D fallback takes
// over, once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RESTORE_WAIT_MS, watchContextLoss } from '../../src/boot/context-loss.js';
import { fakeTimers } from '../fallback/timers.js';

function fakeDoc(visibilityState = 'visible') {
  const doc = new EventTarget();
  doc.visibilityState = visibilityState;
  doc.show = (state) => {
    doc.visibilityState = state;
    doc.dispatchEvent(new Event('visibilitychange'));
  };
  return doc;
}

function setup({ visibility } = {}) {
  const canvas = new EventTarget();
  const doc = fakeDoc(visibility);
  const timers = fakeTimers();
  const log = [];
  const watch = watchContextLoss({
    canvas, doc, timers, onRestored: () => log.push('restored'), onGiveUp: () => log.push('fallback'),
  });
  const lose = () => {
    const event = new Event('webglcontextlost', { cancelable: true });
    canvas.dispatchEvent(event);
    return event;
  };
  const restore = () => canvas.dispatchEvent(new Event('webglcontextrestored'));
  return { canvas, doc, timers, log, watch, lose, restore };
}

test('the wait is about 3 s, as the spec gives none', () => {
  assert.equal(RESTORE_WAIT_MS, 3000);
});

test('a lost context is kept restorable: the loss event is cancelled', () => {
  const { lose } = setup();
  assert.equal(lose().defaultPrevented, true);
});

test('lost, then restored in time: the room redraws and stays 3D', () => {
  const { lose, restore, timers, log } = setup();
  lose();
  timers.advance(RESTORE_WAIT_MS - 1);
  restore();
  timers.advance(60_000);
  assert.deepEqual(log, ['restored']);
  assert.equal(timers.count, 0, 'the switch is cancelled');
});

test('lost with no restore: the fallback takes over after the wait', () => {
  const { lose, timers, log } = setup();
  lose();
  timers.advance(RESTORE_WAIT_MS - 1);
  assert.deepEqual(log, []);
  timers.advance(1);
  assert.deepEqual(log, ['fallback']);
});

test('the switch happens only once, and a late restore or loss changes nothing', () => {
  const { lose, restore, timers, log } = setup();
  lose();
  lose();
  timers.advance(RESTORE_WAIT_MS * 3);
  lose();
  restore();
  timers.advance(RESTORE_WAIT_MS * 3);
  assert.deepEqual(log, ['fallback']);
});

test('a second loss after a restore gets its own full wait', () => {
  const { lose, restore, timers, log } = setup();
  lose();
  restore();
  timers.advance(RESTORE_WAIT_MS * 2);
  lose();
  timers.advance(RESTORE_WAIT_MS - 1);
  assert.deepEqual(log, ['restored']);
  timers.advance(1);
  assert.deepEqual(log, ['restored', 'fallback']);
});

test('a hidden tab waits to be shown: the browser restores it then', () => {
  const { lose, restore, doc, timers, log } = setup({ visibility: 'hidden' });
  lose();
  timers.advance(60_000);
  assert.deepEqual(log, [], 'no switch while in the background');
  doc.show('visible');
  restore();
  timers.advance(60_000);
  assert.deepEqual(log, ['restored']);
});

test('hidden again during the wait, the wait starts afresh when shown', () => {
  const { lose, doc, timers, log } = setup();
  lose();
  timers.advance(RESTORE_WAIT_MS - 1);
  doc.show('hidden');
  timers.advance(60_000);
  doc.show('visible');
  timers.advance(RESTORE_WAIT_MS - 1);
  assert.deepEqual(log, []);
  timers.advance(1);
  assert.deepEqual(log, ['fallback']);
});

test('a restore with no loss before it does nothing', () => {
  const { restore, log } = setup();
  restore();
  assert.deepEqual(log, []);
});

test('dispose ends the watch', () => {
  const { watch, lose, timers, log } = setup();
  watch.dispose();
  lose();
  timers.advance(60_000);
  assert.deepEqual(log, []);
});
