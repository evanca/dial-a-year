// Cue timeline: fires visual beats and audio cues together, by the IDs of the
// dialogue bible (e.g. `OP_VALID_01`). The scene, the audio director
// and the captions all subscribe to the same cue, so they cannot drift apart.
//
// A sequence is a list of cues: { at: ms from start, id, essential?, data? }.
// Cues fire in time order (ties keep list order), and a late frame fires every
// cue it skipped, still in order. Playing a new sequence cancels the old one.
// `finish()` (a Skip button) fires only the essential cues left, such as the
// state change at the end, and drops the decorative ones. `fire(cue)` sends
// one cue to the same listeners outside any sequence (the reaction player uses
// it for cues tied to a moving object, such as a note landing).

export function createTimeline({ knownIds } = {}) {
  const listeners = new Map();
  let run = null;
  let runCount = 0;

  function emit(cue, extra) {
    const event = { id: cue.id, at: cue.at, data: cue.data, run: run?.id ?? null, ...extra };
    for (const key of [cue.id, '*']) {
      for (const listener of listeners.get(key) ?? []) listener(event);
    }
  }

  function end(reason) {
    const done = run;
    run = null;
    done.resolve(reason);
  }

  return {
    // Subscribes to one cue ID, or '*' for all. Returns an unsubscribe.
    on(id, listener) {
      if (!listeners.has(id)) listeners.set(id, new Set());
      listeners.get(id).add(listener);
      return () => listeners.get(id)?.delete(listener);
    },

    get playing() {
      return run !== null;
    },

    // Starts a sequence at `now`. Resolves 'done', 'finished' or 'cancelled'.
    play(cues, { now }) {
      for (const cue of cues) {
        if (!(cue.at >= 0 && Number.isFinite(cue.at))) throw new Error(`Cue ${cue.id} needs a finite time >= 0`);
        if (knownIds && !knownIds.has(cue.id)) throw new Error(`Unknown cue "${cue.id}"`);
      }
      // Validated first, so bad input never stops the sequence already playing.
      if (run) end('cancelled');
      const ordered = cues.map((cue, index) => ({ cue, index }))
        .sort((a, b) => a.cue.at - b.cue.at || a.index - b.index)
        .map(({ cue }) => cue);
      let resolve;
      const settled = new Promise((r) => (resolve = r));
      run = { id: ++runCount, cues: ordered, next: 0, start: now, resolve };
      return settled;
    },

    // Fires every cue due by `now`. Returns true while cues remain.
    update(now) {
      if (!run) return false;
      const current = run;
      while (current.next < current.cues.length && current.cues[current.next].at <= now - current.start) {
        emit(current.cues[current.next++]);
        if (run !== current) return run !== null; // a listener started or stopped a run
      }
      if (current.next >= current.cues.length) end('done');
      return run !== null;
    },

    // Skip: fire the essential cues not yet fired, in order, then stop.
    finish() {
      if (!run) return;
      const current = run;
      while (current.next < current.cues.length) {
        const cue = current.cues[current.next++];
        if (cue.essential) emit(cue, { skipped: true });
        if (run !== current) return;
      }
      end('finished');
    },

    cancel() {
      if (run) end('cancelled');
    },

    fire(cue) {
      emit(cue);
    },
  };
}
