// Reduced motion: the OS setting plus the in-app toggle, and the rule that
// every motion declares what it becomes when motion is reduced.

const QUERY = '(prefers-reduced-motion: reduce)';

// `override` is the in-app toggle: true or false wins, null follows the OS.
export function createMotionPreference({ matchMedia = globalThis.matchMedia, override = null } = {}) {
  const media = matchMedia ? matchMedia(QUERY) : null;
  const listeners = new Set();
  let current = compute();

  function compute() {
    return override ?? Boolean(media?.matches);
  }

  function refresh() {
    const next = compute();
    if (next === current) return;
    current = next;
    for (const listener of listeners) listener(current);
  }

  media?.addEventListener?.('change', refresh);

  return {
    get reduced() {
      return current;
    },
    setOverride(value) {
      override = value;
      refresh();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      media?.removeEventListener?.('change', refresh);
      listeners.clear();
    },
  };
}

// A motion spec: { duration, ease, reduced } where `reduced` is
//   'cut'                 — jump straight to the end state;
//   'fade'                — the caller cross-fades; motion itself cuts;
//   { duration, ease? }   — a shorter, calmer move.
// Returns how to run it right now.
export function planMotion(spec, reduced) {
  if (spec.reduced === undefined) {
    throw new Error('Every motion must declare its reduced-motion fallback');
  }
  if (!reduced) return { kind: 'animate', duration: spec.duration, ease: spec.ease };
  if (spec.reduced === 'cut') return { kind: 'cut' };
  if (spec.reduced === 'fade') return { kind: 'fade', duration: spec.fadeDuration ?? 300 };
  if (typeof spec.reduced === 'object') {
    return { kind: 'animate', duration: spec.reduced.duration, ease: spec.reduced.ease ?? spec.ease };
  }
  throw new Error(`Unknown reduced-motion fallback "${spec.reduced}"`);
}
