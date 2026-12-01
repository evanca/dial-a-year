// The main path on one page load: S01 → S02 → S03 → S04
// → S05 → S06 → S07 → S09, with the invalid years, keyboard and Escape,
// captions, mute and reduced motion along the way. Each step also fails on
// any console error since the step before (chain.mjs).
import { createChain } from './chain.mjs';
import { openGame } from './game.mjs';
import entrance from './main/entrance.mjs';
import dial from './main/dial.mjs';
import call from './main/call.mjs';
import board from './main/board.mjs';
import settings from './main/settings.mjs';

export default {
  name: 'main path',
  async run(t, page) {
    const step = createChain(t, page);
    await step('the game loads with no console errors', () => openGame(page));
    for (const part of [entrance, dial, call, board, settings]) await part(step, page);
  },
};
