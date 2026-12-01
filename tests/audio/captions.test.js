import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCaptions } from '../../src/audio/captions.js';
import { createTimeline } from '../../src/motion/timeline.js';
import { createSettingsStore } from '../../src/settings/store.js';

function setup({ captions = true, muted = true } = {}) {
  const settings = createSettingsStore({ storage: null, matchMedia: null });
  settings.set({ captions, muted });
  const timeline = createTimeline();
  const shown = [];
  let clock = 0;
  const view = {
    show: (text, id) => shown.push(['show', id, text]),
    hide: () => shown.push(['hide']),
  };
  const captions_ = createCaptions({ timeline, settings, view, now: () => clock });
  return { settings, timeline, shown, captions: captions_, tick: (t) => ((clock = t), timeline.update(t), captions_.update(t)) };
}

const LINE = (at, id, text, duration = 1000) => ({ at, id, data: { caption: text, duration } });

test('a caption shows on its cue and hides after its duration', () => {
  const t = setup();
  t.timeline.play([LINE(500, 'OP_VALID_01', 'Are you sure?', 1200)], { now: 0 });
  t.tick(400);
  assert.deepEqual(t.shown, []);
  t.tick(500);
  assert.deepEqual(t.shown, [['show', 'OP_VALID_01', 'Are you sure?']]);
  t.tick(1699);
  assert.equal(t.shown.length, 1);
  t.tick(1700);
  assert.deepEqual(t.shown.at(-1), ['hide']);
  assert.equal(t.captions.current, null);
});

test('captions follow the cue timeline with sound off', () => {
  const t = setup({ muted: true });
  t.timeline.play([LINE(0, 'OP_DIAL_01', 'Dial.')], { now: 0 });
  t.tick(0);
  assert.equal(t.captions.current?.id, 'OP_DIAL_01');
});

test('a new line replaces the one showing', () => {
  const t = setup();
  t.timeline.play([LINE(0, 'A', 'one', 5000), LINE(100, 'B', 'two', 500)], { now: 0 });
  t.tick(0);
  t.tick(100);
  assert.deepEqual(t.shown.map((s) => s[1] ?? 'hide'), ['A', 'B']);
  t.tick(600);
  assert.deepEqual(t.shown.at(-1), ['hide']);
});

test('cues without a caption leave the current line alone', () => {
  const t = setup();
  t.timeline.play([LINE(0, 'A', 'one', 5000), { at: 10, id: 'SFX_THUNDER' }], { now: 0 });
  t.tick(0);
  t.tick(10);
  assert.equal(t.captions.current?.id, 'A');
});

test('with captions off nothing shows; turning them off hides the line', () => {
  const off = setup({ captions: false });
  off.timeline.play([LINE(0, 'A', 'one')], { now: 0 });
  off.tick(0);
  assert.deepEqual(off.shown, []);

  const on = setup();
  on.timeline.play([LINE(0, 'A', 'one', 5000)], { now: 0 });
  on.tick(0);
  on.settings.set({ captions: false });
  assert.deepEqual(on.shown.at(-1), ['hide']);
});

test('a skipped essential line still shows, and clear() hides it', () => {
  const t = setup();
  t.timeline.play([{ ...LINE(3000, 'OP_CHOSEN_01', 'You were chosen.'), essential: true }], { now: 0 });
  t.timeline.finish();
  assert.equal(t.captions.current?.id, 'OP_CHOSEN_01');
  t.captions.clear();
  assert.deepEqual(t.shown.at(-1), ['hide']);
  assert.equal(t.captions.current, null);
});

test('dispose stops listening', () => {
  const t = setup();
  t.captions.dispose();
  t.timeline.fire(LINE(0, 'A', 'one'));
  assert.deepEqual(t.shown, []);
});
