// A real audio director on a fake Web Audio context, for media-element
// players that duck the room on it: settings, the director (unlocked), fake
// <audio> elements that a test can end, and each bus's duck ramps.
import { createAudioDirector } from '../../src/audio/director.js';
import { createSettingsStore } from '../../src/settings/store.js';
import { createFakeContext } from './fake-context.js';

export const near = (a, b) => Math.abs(a - b) < 1e-9;

export function duckRig({ muted = false } = {}) {
  const settings = createSettingsStore({ storage: null, matchMedia: null });
  settings.set({ muted });
  let context = null;
  const director = createAudioDirector({ settings, createContext: () => (context = createFakeContext()) });
  director.unlock();
  const made = [];
  const createAudio = (src) => {
    const listeners = {};
    const audio = {
      src, paused: false, loop: false, volume: 1,
      play: () => Promise.resolve(),
      pause() {
        this.paused = true;
      },
      addEventListener: (type, fn) => (listeners[type] = fn),
      emit: (type) => listeners[type]?.(),
    };
    made.push(audio);
    return audio;
  };
  // [level, at] for each linear ramp on a bus's duck gain.
  const ramps = (bus) => director.buses[bus].outputs[0].gain.calls.filter(([k]) => k === 'ramp').map(([, v, at]) => [v, at]);
  return {
    settings, director, made, createAudio, ramps,
    get context() {
      return context;
    },
  };
}
