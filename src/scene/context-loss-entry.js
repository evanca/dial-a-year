import { watchContextLoss } from '../boot/context-loss.js';
import { resumePlace, saveHandover, sessionStore } from '../boot/handover.js';
import { urlWithYear } from '../share/link.js';

// The room's side of a lost WebGL context (src/boot/context-loss.js): a
// restore redraws the room; no restore in time stops the room's frame loop
// and loads the page again into the 2D fallback where the player was
// (src/boot/handover.js), with `/?year=` kept for a chosen year.
// `state()` is the experience's current state.
export function watchRoomContext({
  canvas, loop, renderer, state, onRestored,
  storage = sessionStore(), location = globalThis.location, ...options
}) {
  return watchContextLoss({
    canvas,
    onRestored,
    onGiveUp() {
      loop.dispose();
      try {
        renderer.dispose();
      } catch {
        // The context is gone; nothing left to free.
      }
      const place = resumePlace(state());
      saveHandover(storage, place);
      location.replace(urlWithYear(location.href, place.year));
    },
    ...options,
  });
}
