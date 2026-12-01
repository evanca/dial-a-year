// The tunnel's whisper line (src/tunnel/ui.js): text only, so it always
// shows, whatever the caption and sound settings, and the live region reads
// it. Full motion: letter by letter, like a riddle; reduced motion: the
// whole line with a plain fade.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createCaptions, revealPlan, STEP_MAX, STEP_MIN } from '../../src/tunnel/ui.js';

const realSetTimeout = globalThis.setTimeout;
afterEach(() => (globalThis.setTimeout = realSetTimeout));

function fakeRoot() {
  const classes = new Set();
  const vars = {};
  const attrs = {};
  const doc = {
    createTextNode: (text) => ({ text }),
    createElement: () => {
      const style = {};
      return { className: '', textContent: '', style: { setProperty: (k, v) => (style[k] = v), vars: style } };
    },
  };
  const line = {
    textContent: '', children: [], ownerDocument: doc,
    setAttribute: (k, v) => (attrs[k] = v),
    replaceChildren(...nodes) {
      this.children = nodes;
      this.textContent = nodes.map((n) => n.text ?? n.textContent).join('');
    },
  };
  const live = { textContent: '' };
  const box = {
    hidden: true, dataset: {}, offsetWidth: 0,
    classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)) },
    style: { setProperty: (k, v) => (vars[k] = v) },
    querySelector: (s) => (s === '.tn-caption__line' ? line : null),
  };
  const root = { querySelector: (s) => ({ '.tn-caption': box, '.tn-live': live })[s] ?? null };
  return { root, box, line, live, classes, vars, attrs };
}

test('a whisper line shows letter by letter, holds its time, is read once, then hides', () => {
  const timers = [];
  globalThis.setTimeout = (fn, ms) => timers.push([fn, ms]);
  const f = fakeRoot();
  createCaptions({ root: f.root }).show('WHISPER_02', 'It heard you dial.', 2100);
  assert.equal(f.box.hidden, false);
  assert.equal(f.line.textContent, 'It heard you dial.');
  const spans = f.line.children.filter((n) => 'className' in n);
  assert.equal(spans.length, 'Itheardyoudial.'.length, 'one span per letter, spaces as gaps');
  assert.ok(spans.some((n) => n.className.includes('tn-l--flicker')), 'a few letters flicker in');
  assert.equal(f.attrs['aria-hidden'], 'true', 'the letters are never spelled out');
  assert.equal(f.live.textContent, 'It heard you dial.');
  assert.equal(f.vars['--tn-hold'], '2100ms');
  assert.ok(f.classes.has('tn-caption--moves'));
  assert.equal(timers.at(-1)[1], 2100);
  timers.at(-1)[0]();
  assert.equal(f.box.hidden, true);
});

test('reduced motion: the whole line at once, a plain fade', () => {
  globalThis.setTimeout = () => 0;
  const f = fakeRoot();
  createCaptions({ root: f.root, reduced: () => true }).show('WHISPER_04', 'Keep the line open.', 3500);
  assert.equal(f.box.hidden, false);
  assert.equal(f.line.textContent, 'Keep the line open.');
  assert.deepEqual(f.line.children, [], 'no letter spans');
  assert.ok(!f.classes.has('tn-caption--moves'));
});

test('Gentle: the letters still appear in turn, none flicker', () => {
  globalThis.setTimeout = () => 0;
  const f = fakeRoot();
  createCaptions({ root: f.root, gentle: () => true }).show('WHISPER_03', 'Closer. Come closer.', 2100);
  assert.ok(f.line.children.every((n) => !n.className?.includes('flicker')));
});

test('the reveal fits in the first part of the hold, at a readable pace', () => {
  for (const [text, hold] of [['It heard you dial.', 2100], ['The year remembers your name.', 3500], ['Hi.', 2100]]) {
    const { step, letters } = revealPlan(text, hold);
    const last = Math.max(...letters.filter((l) => !l.space).map((l) => l.at));
    assert.ok(step >= STEP_MIN && step <= STEP_MAX, `${text}: step ${step}`);
    assert.ok(last + 650 <= hold * 0.84, `${text}: the last letter settles before the fade-out (${last} ms)`);
  }
});
