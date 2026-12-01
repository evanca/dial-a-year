// Reloading a year's board: the page comes back with the
// invitation to that year, and Enter YYYY returns to its board, not to the
// room or the middle of a dialogue.
import assert from 'node:assert/strict';
import { skipTravel } from '../game.mjs';
import { reloadGame } from '../history.mjs';

const toTunnel = `window.__call.experience.state.name === 'TIME_TUNNEL'`;

export default async function reload(step, page, year) {
  await step(`Enter ${year} from the invitation lands on the ${year} board`, async () => {
    // Held dark, as openGame does (game.mjs).
    await page.waitFor(`window.__lightning`, { timeout: 60_000, what: 'the lightning hook' });
    await page.evaluate(`(window.__lightning.preview(0), true)`);
    await page.clickUntil({ name: `Enter ${year}` }, toTunnel);
    await skipTravel(page, year);
  });

  await step(`reloading /?year=${year} on the board brings back the ${year} invitation, then the ${year} board`, async () => {
    await reloadGame(page);
    assert.equal(await page.evaluate(`new URLSearchParams(location.search).get('year')`), String(year));
    assert.equal(await page.state(), 'SHARED_ENTRY');
    assert.match(await page.text('dialog.share-dialog--entry[open]'), new RegExp(`Someone has opened a door to ${year} for you\\.`));
    await page.clickUntil({ name: `Enter ${year}` }, toTunnel);
    await skipTravel(page, year);
  });
}
