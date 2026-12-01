import { LOST_LINE } from '../boot/handover.js';
import { createExperience } from '../experience/controller.js';
import { createFallbackFlow } from '../fallback/flow.js';
import { yearForm } from '../fallback/year-form.js';
import { mountSettings } from '../settings/panel.js';
import { createSettingsStore } from '../settings/store.js';
import { birthdayFor } from '../share/birthday.js';
import { mountBadLink, mountSharedEntry } from '../share/dialogs.js';
import { createShareRouter } from '../share/router.js';
import { setupBoardOnly } from './board-only.js';
import { LINES } from './lines.js';
import { createAnnouncer } from './voice-ui.js';

// A live region filled in the same task it is added is often not read, so
// the line goes in a moment later (textContent only, voice-ui.js).
const ANNOUNCE_DELAY_MS = 250;

function announceOnce(text) {
  const announce = createAnnouncer();
  setTimeout(() => announce(text), ANNOUNCE_DELAY_MS);
}

// The 2D fallback (src/fallback/flow.js) on the game page, started by the
// boot gate (boot-gate.js) when the room cannot open: no WebGL, a failed
// start, or no room after 10 s. The canvas goes; the page's CSS
// (fallback.css) keys off <html data-boot="fallback">, and the loading line
// stays until <html data-fallback> says the first screen is up. The utility cluster,
// the share links (?year=, the router), the board and its exit are the
// game's own. `reason` is 'no-webgl', 'error', 'late' or 'context-lost';
// the run is on window.__fallback for the browser tests.
// After a lost context, `resume` is the player's place (src/boot/handover.js):
// the fallback opens there instead of on the title card, and says why once.
export function startFallback({ reason, resume = null } = {}) {
  document.getElementById('scene').hidden = true;
  const params = new URLSearchParams(location.search);
  const settings = createSettingsStore();
  mountSettings({ store: settings });
  const preference = settings.motion;
  const experience = createExperience({ yearParam: params.get('year') });
  const router = createShareRouter({ experience });
  setupBoardOnly({ experience, settings, preference });

  let flow = null;
  const form = yearForm({ lines: LINES, onYear: (year) => flow.onYear(year) });
  flow = createFallbackFlow({ experience, settings, preference, form });
  const { state } = experience;
  if (resume && resume.to !== 'invite') {
    flow.resume(resume);
    announceOnce(LOST_LINE);
  } else {
    if (state.name === 'SHARED_ENTRY') {
      mountSharedEntry({
        year: state.year, birthday: birthdayFor(state.year, `?${params}`), preference,
        onEnter: () => flow.enterShared(), onExplore: () => flow.explore(),
      });
    }
    flow.start();
    if (router.badLink) mountBadLink({ preference, onEnter: () => flow.focusTitle() });
    if (resume) announceOnce(LOST_LINE);
  }
  // Its first screen is up: the loading line may go (boot.css).
  document.documentElement.dataset.fallback = 'up';
  window.__fallback = { experience, reason, resume };
}
