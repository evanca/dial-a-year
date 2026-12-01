// Shared rig for the S01 tests: the real experience machine, timeline,
// settings, audio director (on a fake Web Audio context) and entrance
// sound, a fake DOM, a hand-stepped loop and a stage that records calls.
import { createExperience } from '../../src/experience/controller.js';
import { createTimeline } from '../../src/motion/timeline.js';
import { createSettingsStore } from '../../src/settings/store.js';
import { createAudioDirector } from '../../src/audio/director.js';
import { createEntranceScene } from '../../src/entrance/scene.js';
import { createEntranceSound } from '../../src/entrance/sound.js';
import { createFakeContext } from '../audio/fake-context.js';

export function fakeLoop() {
  let t = 0;
  const animators = new Set();
  return {
    now: () => t,
    add: (fn) => animators.add(fn),
    advance(ms) {
      const end = t + ms;
      while (t < end) {
        t = Math.min(end, t + 16);
        for (const fn of [...animators]) if (!fn(t)) animators.delete(fn);
      }
    },
  };
}

function fakeKeys() {
  const listeners = [];
  return {
    addEventListener: (type, fn) => listeners.push(fn),
    removeEventListener: () => {},
    press(key) {
      const event = { key, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
      listeners.forEach((fn) => fn(event));
      return event;
    },
  };
}

// Lets fetch and decode promises settle.
export const flush = () => new Promise((resolve) => setImmediate(resolve));

export function setup({ reduced = false, savedMuted = true, then = () => {}, mountGift, reportGift } = {}) {
  const experience = createExperience();
  const loop = fakeLoop();
  const timeline = createTimeline();
  const settings = createSettingsStore({ storage: null, matchMedia: null });
  settings.set({ muted: savedMuted });
  const contexts = [];
  const director = createAudioDirector({
    settings,
    createContext: () => {
      const c = createFakeContext();
      contexts.push(c);
      return c;
    },
  });
  const fetched = [];
  const fetch = (url) => {
    fetched.push(url);
    return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve({ url }) });
  };
  const sound = createEntranceSound({ director, root: 'audio/', fetch });
  const log = [];
  const pictures = [];
  const stage = {
    title: () => log.push([loop.now(), 'title']),
    picture: (levels) => pictures.push([loop.now(), levels]),
    camera: () => log.push([loop.now(), 'camera']),
    sway: () => {},
    skip(atBlack) {
      log.push([loop.now(), 'skip']);
      atBlack();
    },
    holdFocus: () => log.push([loop.now(), 'holdFocus']),
    done: () => log.push([loop.now(), 'done']),
  };
  const announced = [];
  const handOffs = [];
  const keys = fakeKeys();
  const scene = createEntranceScene({
    experience, timeline, loop, stage, settings, sound, keys,
    soundOn: () => director.unlock(),
    announce: (text) => announced.push([loop.now(), text]),
    reduced: () => reduced,
    onHandOff: (info) => {
      handOffs.push([loop.now(), info]);
      then(info);
    },
    parent: globalThis.document.body,
    mountGift,
    reportGift,
  });
  return { experience, loop, timeline, settings, director, contexts, fetched, scene, log, pictures, announced, handOffs, keys };
}

export const at = (t, step) => t.log.find(([, k]) => k === step)?.[0];
// Sources started on the fake context, with the file each came from.
export const started = (t) => (t.contexts[0]?.sources ?? []).filter((s) => s.started !== null).map((s) => s.buffer.from.url);
