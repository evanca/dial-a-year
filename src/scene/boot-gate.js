import { installErrorHook } from '../boot/error-hook.js';
import { createBootGate } from '../boot/gate.js';
import { sessionStore, takeHandover } from '../boot/handover.js';

// The page's one boot gate (src/boot/gate.js). index.html loads this module
// on its own, ahead of main.js, so the room's 10 s deadline runs while
// main.js and three.js are still loading; main.js imports the same module.
// The 2D fallback (fallback-entry.js) loads only when it is needed. If even
// that cannot load, the page shows the plain dead-line sentence.
// A page loaded again after the room lost WebGL for good
// (context-loss-entry.js) skips the room: the fallback starts at once, at
// the player's place.
export function showDeadLine() {
  document.documentElement.dataset.fallback = 'dead';
  document.getElementById('scene').hidden = true;
  document.getElementById('fallback').hidden = false;
}

const resume = takeHandover(sessionStore());

export const gate = createBootGate({
  root: document.documentElement,
  onFallback: (reason) => {
    import('./fallback-entry.js')
      .then(({ startFallback }) => startFallback({ reason, resume }))
      .catch((error) => {
        console.error('The 2D fallback failed to start', error);
        showDeadLine();
      });
  },
});

installErrorHook({ gate });

if (resume) gate.fallback('context-lost');
