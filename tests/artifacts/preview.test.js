// The panel's audio previews: one at a time, muted state, a clip that
// fails takes its control away, and the room-audio hook.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from '../board/fake-dom.js';
import { createPreviews } from '../../src/artifacts/preview.js';

const { doc } = installDom();

function fakeAudio(src) {
  const a = {
    src, paused: true, listeners: {}, playResult: Promise.resolve(),
    addEventListener(type, fn) { this.listeners[type] = fn; },
    play() { this.paused = false; return this.playResult; },
    pause() { this.paused = true; },
  };
  fakeAudio.made.push(a);
  return a;
}
fakeAudio.made = [];

function setup(soundOn = true) {
  fakeAudio.made.length = 0;
  const store = { soundOn };
  const events = [];
  const previews = createPreviews({ store, onPreview: (on) => events.push(on), createAudio: fakeAudio });
  const mk = (url = 'https://example.org/a.mp3') => {
    const wrap = previews.control({ url, rights: 'CC0' });
    doc.body.append(wrap);
    return wrap;
  };
  return { store, events, previews, mk };
}
const button = (wrap) => wrap.querySelector('button');

test('a clip with an unsafe or missing URL gets an empty control', () => {
  const { mk } = setup();
  for (const url of ['javascript:alert(1)', 'data:audio/mp3;base64,AA', null, 'not a url']) {
    assert.equal(mk(url).children.length, 0, String(url));
  }
});

test('click plays, flips the label, tells the room; a second click stops', () => {
  const { mk, events } = setup();
  const b = button(mk());
  b.click();
  assert.equal(b.textContent, 'Stop preview');
  assert.equal(fakeAudio.made.length, 1);
  assert.equal(fakeAudio.made[0].paused, false);
  assert.deepEqual(events, [true]);
  b.click();
  assert.equal(b.textContent, 'Play preview');
  assert.equal(fakeAudio.made[0].paused, true);
  assert.deepEqual(events, [true, false]);
});

test('starting a second clip stops the first', () => {
  const { mk } = setup();
  const a = button(mk());
  const b = button(mk('https://example.org/b.mp3'));
  a.click();
  b.click();
  assert.equal(a.textContent, 'Play preview');
  assert.equal(b.textContent, 'Stop preview');
  assert.equal(fakeAudio.made[0].paused, true);
  assert.equal(fakeAudio.made[1].paused, false);
});

test('muted: the button is aria-disabled, the note shows, click does nothing', () => {
  const { mk, events } = setup(false);
  const wrap = mk();
  const b = button(wrap);
  assert.equal(b.getAttribute('aria-disabled'), 'true');
  assert.equal(wrap.querySelector('.artifact-preview-note').hidden, false);
  b.click();
  assert.equal(fakeAudio.made.length, 0);
  assert.deepEqual(events, []);
});

test('sync: muting stops a playing clip; unmuting enables the buttons', () => {
  const { mk, store, previews } = setup();
  const wrap = mk();
  button(wrap).click();
  store.soundOn = false;
  previews.sync();
  assert.equal(fakeAudio.made[0].paused, true);
  assert.equal(button(wrap).getAttribute('aria-disabled'), 'true');
  store.soundOn = true;
  previews.sync();
  assert.equal(button(wrap).getAttribute('aria-disabled'), 'false');
  assert.equal(wrap.querySelector('.artifact-preview-note').hidden, true);
});

test('a clip that ends returns the button to Play', () => {
  const { mk, events } = setup();
  const b = button(mk());
  b.click();
  fakeAudio.made[0].listeners.ended();
  assert.equal(b.textContent, 'Play preview');
  assert.deepEqual(events, [true, false]);
});

test('an audio error removes the control and stops the room hand-off', () => {
  const { mk, events } = setup();
  const wrap = mk();
  button(wrap).click();
  fakeAudio.made[0].listeners.error();
  assert.equal(wrap.children.length, 0);
  assert.deepEqual(events, [true, false]);
});

test('a rejected play() removes the control too', async () => {
  const { mk } = setup();
  const wrap = mk();
  const orig = fakeAudio.made;
  const b = button(wrap);
  // The next audio made rejects its play().
  const make = (src) => { const a = fakeAudio(src); a.playResult = Promise.reject(new Error('blocked')); return a; };
  const previews = createPreviews({ store: { soundOn: true }, createAudio: make });
  const w2 = previews.control({ url: 'https://example.org/c.mp3', rights: 'CC0' });
  doc.body.append(w2);
  button(w2).click();
  await new Promise((r) => setImmediate(r));
  assert.equal(w2.children.length, 0);
  assert.ok(b && orig);
});

test('reset stops the clip and forgets every control', () => {
  const { mk, previews, store, events } = setup();
  const wrap = mk();
  button(wrap).click();
  previews.reset();
  assert.equal(fakeAudio.made[0].paused, true);
  assert.deepEqual(events, [true, false]);
  store.soundOn = false;
  previews.sync(); // the forgotten control is not touched
  assert.equal(button(wrap).getAttribute('aria-disabled'), 'false');
});

test('stop with nothing playing does not tell the room', () => {
  const { previews, events } = setup();
  previews.stop();
  assert.deepEqual(events, []);
});
