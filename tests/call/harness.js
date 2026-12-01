// A live call scene on the fake DOM: the real machine, timeline, cards,
// controls and lines; a frame loop stepped by hand; a stage, sound and
// keyboard that record what they were asked to do.
import { createExperience } from '../../src/experience/controller.js';
import { createTimeline } from '../../src/motion/timeline.js';
import { createSettingsStore } from '../../src/settings/store.js';
import { createCallLines } from '../../src/call/lines.js';
import { createCallScene } from '../../src/call/scene.js';
import { createLineMemory } from '../../src/audio/line-memory.js';
import { createTakes } from '../../src/audio/takes.js';
import { createAskedCount } from '../../src/call/asked.js';
import { GUARD_MS } from '../../src/call/timing.js';
import { button, createFakeDocument } from '../share/fake-dom.js';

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

// Voice lines and stings play until the test ends them (`end(id)`), or are
// silent with sound off.
function fakeSound(settings, clock) {
  const log = [];
  const lines = new Map();
  let speaking = null;
  const playing = (id, onEnd = () => {}) => {
    let resolve;
    const ended = new Promise((r) => (resolve = r));
    lines.set(id, () => {
      onEnd();
      resolve();
    });
    return { ended };
  };
  return {
    log,
    get speaking() {
      return speaking !== null;
    },
    voice(id) {
      log.push(['voice', id]);
      if (!settings.soundOn) return null;
      speaking = id;
      return playing(id, () => speaking === id && (speaking = null));
    },
    end: (id) => lines.get(id)?.(),
    effect: (id, options) => log.push(['effect', id, options?.loop ? 'loop' : options?.cut ?? null]),
    sting(id) {
      log.push(['effect', id, null]);
      return settings.soundOn ? playing(id) : null;
    },
    // The hush before the Operator answers, with when it was asked for.
    nearSilence: (on) => log.push(['nearSilence', on, clock.now()]),
    // S04's stillness duck, the same way.
    still: (on) => log.push(['still', on, clock.now()]),
    stopLine: () => log.push(['stopLine']),
    stopEffects: () => log.push(['stopEffects']),
    stop: () => log.push(['stop']),
  };
}

// `storage` is the session store the question count is kept in (none: a
// fresh count in memory, so no test sees another's calls).
export function setup({ captions = true, soundOn = false, reduced = false, storage = null } = {}) {
  const doc = (globalThis.document = createFakeDocument());
  const experience = createExperience();
  for (const type of ['ENTER', 'SKIP', 'YES']) experience.send({ type });
  const loop = fakeLoop();
  const settings = createSettingsStore({ storage: null, matchMedia: null });
  settings.set({ captions, muted: !soundOn });
  const stage = { log: [] };
  for (const k of ['still', 'toDial', 'status', 'react', 'toReceiver', 'handOff']) {
    stage[k] = (arg) => stage.log.push([loop.now(), k, arg]);
  }
  const air = [];
  const captionsShown = [];
  const tvShown = [];
  const announced = [];
  const sound = fakeSound(settings, loop);
  const lines = createCallLines({
    clock: loop, settings, announce: (text) => announced.push(text),
    air: { show: (text) => air.push(text), hide() {} },
    caption: { show: (text, tag) => captionsShown.push(tag ? `${tag} ${text}` : text), hide() {} },
    tv: { show: (text) => tvShown.push(text), hide() {} },
  });
  const keys = new Set();
  const input = { addEventListener: (type, fn) => keys.add(fn), removeEventListener: (type, fn) => keys.delete(fn) };
  const asked = createAskedCount({ storage });
  const scene = createCallScene({ experience, timeline: createTimeline(), clock: loop, stage, sound, lines, input, reduced: () => reduced, asked, takes: createTakes({ memory: createLineMemory({ storage }) }) });

  const t = {
    doc, experience, loop, settings, stage, sound, scene, air, captionsShown, tvShown, announced,
    get state() {
      return experience.state.name;
    },
    dial(year = 1985) {
      experience.send({ type: 'YEAR_JUDGED', result: { kind: 'valid', year } });
    },
    // Presses a card or control button by its label, after the input guard.
    press(label) {
      loop.advance(GUARD_MS);
      const b = button(doc.body, label);
      if (!b) throw new Error(`no button "${label}"`);
      b.click();
    },
    escape({ repeat = false } = {}) {
      const event = { key: 'Escape', repeat, target: doc.body, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {} };
      const card = scene.card;
      if (card) card.node.dispatch('keydown', { key: 'Escape', repeat });
      else keys.forEach((fn) => fn(event));
      return event;
    },
    at: (step) => stage.log.find(([, k]) => k === step)?.[0],
    calls: (step) => stage.log.filter(([, k]) => k === step).map(([, , arg]) => arg),
  };
  return t;
}

// Drives a fresh call to the Operator's question, buttons enabled (muted).
export function toQuestion(options) {
  const t = setup(options);
  t.dial();
  t.loop.advance(4300);
  t.press('Call the Number');
  t.loop.advance(11600);
  t.loop.advance(3300);
  return t;
}
