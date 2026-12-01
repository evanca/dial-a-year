// TXT_AUDIO_BLOCK_01: "Tap to enable sound." shows only when a gesture asked
// for sound and the browser kept the context suspended, hides once a tap
// resumes it, never shows while muted, and is announced once.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createAudioDirector } from '../../src/audio/director.js';
import { createSettingsStore } from '../../src/settings/store.js';
import { AUDIO_BLOCK_TEXT, GRACE_MS, mountSoundPrompt } from '../../src/settings/sound-prompt.js';
import { createFakeContext } from '../audio/fake-context.js';
import { installDom } from '../board/fake-dom.js';

beforeEach(() => installDom());
afterEach(() => delete globalThis.document);

// A browser that refuses to start audio until `allow()`: resume() leaves the
// context suspended.
function blockingContext() {
  const context = createFakeContext();
  const resume = context.resume;
  context.blocked = true;
  context.resume = () => {
    if (!context.blocked) return resume();
    context.resumes += 1;
    return Promise.resolve();
  };
  return context;
}

function setup({ muted = false, intensity = 'standard', blocked = true } = {}) {
  const settings = createSettingsStore({ storage: null, matchMedia: null });
  settings.set({ muted, intensity });
  let context = null;
  const director = createAudioDirector({
    settings,
    createContext: () => (context = blocked ? blockingContext() : createFakeContext()),
  });
  const pending = [];
  const timers = {
    setTimeout: (fn, ms) => pending.push({ fn, ms }),
    clearTimeout: () => pending.splice(0),
  };
  const cluster = document.createElement('nav');
  const mute = document.createElement('button');
  mute.id = 'settings-mute';
  cluster.append(mute);
  document.body.append(cluster);
  const said = [];
  const prompt = mountSoundPrompt({ director, settings, cluster, announce: (text) => said.push(text), timers });
  const wait = () => {
    for (const t of pending.splice(0)) {
      assert.equal(t.ms, GRACE_MS);
      t.fn();
    }
  };
  return { settings, director, prompt, said, wait, mute, get context() { return context; } };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

test('shown with the spec text when the context stays suspended after a gesture', async () => {
  const t = setup();
  assert.equal(t.prompt.node.hidden, true, 'nothing before a gesture');
  t.director.unlock();
  assert.equal(t.prompt.node.hidden, true, 'the browser gets a moment first');
  t.wait();
  assert.equal(t.prompt.node.hidden, false);
  assert.equal(t.prompt.node.textContent, AUDIO_BLOCK_TEXT);
  assert.equal(AUDIO_BLOCK_TEXT, 'Tap to enable sound.');
  assert.equal(t.prompt.node.tagName, 'BUTTON', 'keyboard-focusable');
  assert.ok(t.prompt.node.classList.contains('utility-button'));
});

test('not shown when the browser starts audio on the gesture', () => {
  const t = setup({ blocked: false });
  t.director.unlock();
  t.wait();
  assert.equal(t.prompt.node.hidden, true);
});

test('a tap resumes the context, then the prompt hides for good', async () => {
  const t = setup();
  t.director.unlock();
  t.wait();
  t.prompt.node.focus();
  t.context.blocked = false;
  t.prompt.node.click();
  await flush();
  assert.equal(t.context.state, 'running');
  assert.equal(t.prompt.node.hidden, true);
  assert.equal(document.activeElement, t.mute, 'focus lands on Mute, not <body>');
  // The browser suspends it again later (a call, a locked screen): no prompt.
  t.context.state = 'suspended';
  t.context.onstatechange();
  t.settings.set({ muted: true });
  t.settings.set({ muted: false });
  t.wait();
  assert.equal(t.prompt.node.hidden, true);
});

test('a tap the browser still refuses keeps the prompt up', async () => {
  const t = setup();
  t.director.unlock();
  t.wait();
  t.prompt.node.click();
  await flush();
  assert.equal(t.prompt.node.hidden, false);
});

test('never shown while muted or at Muted intensity', () => {
  for (const options of [{ muted: true }, { intensity: 'muted' }]) {
    const t = setup(options);
    t.director.unlock();
    t.wait();
    assert.equal(t.prompt.node.hidden, true, JSON.stringify(options));
    assert.deepEqual(t.said, []);
  }
});

test('muting hides it at once; unmuting brings it back after the wait', () => {
  const t = setup();
  t.director.unlock();
  t.wait();
  t.settings.set({ muted: true });
  assert.equal(t.prompt.node.hidden, true);
  t.settings.set({ muted: false });
  assert.equal(t.prompt.node.hidden, true);
  t.wait();
  assert.equal(t.prompt.node.hidden, false);
});

test('announced once through the live region, however often it shows', () => {
  const t = setup();
  t.director.unlock();
  t.wait();
  t.settings.set({ intensity: 'muted' });
  t.settings.set({ intensity: 'standard' });
  t.wait();
  assert.equal(t.prompt.node.hidden, false);
  assert.deepEqual(t.said, [AUDIO_BLOCK_TEXT]);
});

test('dispose removes the prompt and stops listening', () => {
  const t = setup();
  t.prompt.dispose();
  t.director.unlock();
  t.wait();
  assert.equal(t.prompt.node.isConnected, false);
  assert.deepEqual(t.said, []);
});
