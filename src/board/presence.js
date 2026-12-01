// Which topics get a pin. A pin is on the board only
// when its topic has data or is still arriving: never for a topic the index
// marks missing or failed, never for a file with no artifacts, and never
// before the index says which topics exist. A runtime failure keeps its pin,
// as a loading face, only while a quiet retry is still to come.
//
//   shownState(t, { indexed, retrying }) → the state to draw, or null for no pin

// One shared object, so a pin that keeps waiting is not redrawn.
export const LOADING = Object.freeze({ state: 'loading', kind: null, reason: null, card: null });

export function shownState(t, { indexed, retrying = false }) {
  if (!indexed || !t) return null;
  if (t.state === 'loading') return t;
  if (t.state === 'ready') return t.card?.count === 0 ? null : t;
  if (t.state === 'failed' && t.kind && retrying) return LOADING;
  return null;
}
