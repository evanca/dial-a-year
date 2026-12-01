import { mountSettings } from '../settings/panel.js';
import { createSettingsStore } from '../settings/store.js';
import { createExperience } from '../experience/controller.js';
import { sharedYear } from '../experience/machine.js';
import { createTransport } from '../year-data/transport.js';
import { setupBoardOnly } from './board-only.js';
import { reviewTransport } from './board-review-net.js';

// The year corkboard (S07) for review: ?board=1985. The call and the tunnel
// are skipped (the machine goes the shared-link way: ENTER_YEAR, SKIP), the
// year loads through the data layer, and the board runs as it does in the
// game (board-only.js). ?boardDelay=ms holds each topic back (loading
// faces); ?boardFail=events,prices:offline fails topics at runtime, and
// ?boardFail=index the year. Hang up and Escape open the real S09 exit
// dialog (board-review-exit.js); Dial Another Year turns the papers to dust.
// The 3D room is not built for this review (the board's wall stands in for
// the S07_board shot).
export function bootBoardReview() {
  document.getElementById('scene').hidden = true;
  const settings = createSettingsStore();
  mountSettings({ store: settings });
  setupBoardReview({ params: new URLSearchParams(location.search), settings, preference: settings.motion });
}

export function setupBoardReview({ params, settings, preference }) {
  const year = sharedYear(params.get('board')) ?? 1985;
  const experience = createExperience({ yearParam: String(year) });
  const { data, exit } = setupBoardOnly({
    experience, settings, preference,
    transport: reviewTransport(createTransport(), { delay: Number(params.get('boardDelay')) || 0, fail: params.get('boardFail') }),
  });
  window.__exit = exit;
  window.__yearData = data;
  window.__experience = experience;
  data.select(year);
  experience.send({ type: 'ENTER_YEAR' });
  experience.send({ type: 'SKIP' });
}
