// The accessibility audit, opt-in and slow:
//   npm run test:browser -- --only a11y          # every a11y suite
//   npm run test:browser -- --only "a11y boards" # one of them
// Findings and evidence go to screenshots/a11y/ (report.mjs).
import boards from './a11y/boards.mjs';
import fallback from './a11y/fallback.mjs';
import scenes from './a11y/scenes.mjs';
import flashes from './a11y/flashes.mjs';
import giftFlow from './a11y/gift-flow.mjs';

export default [boards, fallback, scenes, flashes, giftFlow];
