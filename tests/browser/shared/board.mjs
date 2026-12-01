// On a shared year's board: Copy Invitation Link copies
// the canonical /?year=YYYY, and the browser's Back opens the exit prompt
// instead of leaving the year.
import assert from 'node:assert/strict';
import { expectButtons } from '../game.mjs';
import { goBack } from '../history.mjs';

const INVITE = 'dialog.share-dialog--invite[open]';
const COPIED = 'Invitation link copied.';
const state = (name) => `window.__call.experience.state.name === ${JSON.stringify(name)}`;

// Lets the page write and read the clipboard. Resolves false where Chrome
// refuses, and the check falls back to the dialog's own field and status.
async function grantClipboard(page) {
  try {
    await page.send('Browser.grantPermissions', {
      origin: page.origin, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'],
    });
    return true;
  } catch {
    return false;
  }
}

export default async function board(step, page, year) {
  const link = `${page.origin}/?year=${year}`;

  await step(`S08: Copy Invitation Link copies /?year=${year}; Close returns to the board`, async () => {
    const granted = await grantClipboard(page);
    await page.clickUntil('button.share', state('SHARE_PROMPT'));
    await page.waitFor(`document.querySelector(${JSON.stringify(INVITE)})`, { what: 'the invitation dialog' });
    assert.equal(await page.evaluate(`document.querySelector('${INVITE} .sd-link').value`), link);
    await page.clickUntil({ name: 'Copy Invitation Link' }, `document.querySelector('${INVITE} .sd-status-text')?.textContent === ${JSON.stringify(COPIED)}`);
    if (granted) assert.equal(await page.evaluate(`navigator.clipboard.readText()`), link);
    await page.clickUntil({ name: 'Close' }, state('YEAR_BOARD'));
    await page.waitFor(`!document.querySelector('${INVITE}')`, { what: 'the invitation to close' });
  });

  await step(`S07: browser Back on the board opens the exit prompt; Stay in ${year} keeps the board`, async () => {
    await goBack(page);
    await page.waitState('EXIT_PROMPT');
    await expectButtons(page, 'dialog[open] .ex-btn', [`Stay in ${year}`, 'Dial Another Year', 'Leave the Room']);
    assert.equal(await page.evaluate(`new URLSearchParams(location.search).get('year')`), String(year));
    await page.clickUntil({ name: `Stay in ${year}` }, state('YEAR_BOARD'));
    assert.equal(await page.text('#board-title'), `${year} board`);
    assert.equal(await page.evaluate(`new URLSearchParams(location.search).get('year')`), String(year));
  });
}
