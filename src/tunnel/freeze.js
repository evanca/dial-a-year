// A frozen review frame (?t= in the app, ?tunnelAt= in the game)
// shows the caption the live run would show at that moment.
import { tunnelCues } from './sequence.js';

export function captionCueAt(t, { reduced = false } = {}) {
  return tunnelCues({ reduced }).find((c) => c.data?.caption && t >= c.at && t < c.at + c.data.duration) ?? null;
}

export function captionAt(t, { reduced, captions }) {
  const cue = captionCueAt(t, { reduced });
  if (cue) captions.show(cue.id, cue.data.caption, 1e9);
  return cue;
}
