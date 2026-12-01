// Runs the experience machine and tells scenes when they start and stop.
// A scene registers enter/exit hooks for the states it owns; the controller
// calls exit on the old state before enter on the new one, so only one scene
// is ever live.
import { initialState, transition } from './machine.js';

export function createExperience({ yearParam, onError = (err) => console.error(err) } = {}) {
  let state = initialState({ yearParam });
  const scenes = new Map();
  const listeners = new Set();
  let sending = false;
  const queue = [];

  function call(fn, ...args) {
    try {
      fn?.(...args);
    } catch (err) {
      onError(err);
    }
  }

  function apply(event) {
    const next = transition(state, event);
    if (next === state) return false;
    const previous = state;
    state = next;
    if (previous.name !== next.name) {
      call(scenes.get(previous.name)?.exit, previous, event);
      call(scenes.get(next.name)?.enter, next, event);
    }
    listeners.forEach((fn) => call(fn, next, previous, event));
    return true;
  }

  return {
    get state() {
      return state;
    },
    // Events sent from inside a hook run after the current one finishes, so
    // hooks always see states in order.
    send(event) {
      if (sending) {
        queue.push(event);
        return true;
      }
      sending = true;
      let moved;
      try {
        moved = apply(event);
        while (queue.length) apply(queue.shift());
      } finally {
        sending = false;
      }
      return moved;
    },
    on(name, hooks) {
      scenes.set(name, hooks);
      return () => scenes.delete(name);
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    // Calls the first scene's enter hook once every scene is registered.
    start() {
      call(scenes.get(state.name)?.enter, state, null);
    },
  };
}
