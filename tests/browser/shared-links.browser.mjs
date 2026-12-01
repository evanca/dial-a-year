// Shared links, and a malformed share URL: a valid
// ?year=1985 goes from the invitation straight into the tunnel; a bad link
// lands on the friendly page and the URL drops the year. The first load
// also sets the OS reduced-motion preference, before the page starts. On the
// board: Copy Invitation Link and browser Back (shared/board.mjs); a
// birthday link to its board and card (shared/birthday.mjs); an old
// link to 1987, then Reload on its board (shared/reload.mjs). A Gift_Link's
// Day_Card, at four sizes, and the screenshots for review (gift-shots.mjs).
import assert from 'node:assert/strict';
import { createChain } from './chain.mjs';
import { openGame, expectButtons, expectFocus, skipTravel, tunnelView, waitDial, watchTunnel } from './game.mjs';
import board from './shared/board.mjs';
import {
  expectCard, expectDayCard, expectDayCardFadesOnly, expectDayCardInert, expectDayCardSizes, expectInvitation,
  expectNoDayCard, expectShareBirthday, giftSearch, operatorSeen, pickDayCardDate,
} from './shared/birthday.mjs';
import giftShots from './shared/gift-shots.mjs';
import reload from './shared/reload.mjs';

export default {
  name: 'shared links',
  async run(t, page) {
    const step = createChain(t, page);
    await step('?year=1985 opens the invitation, focus on Enter 1985', async () => {
      await openGame(page, '&year=1985', { reduced: true });
      assert.equal(await page.state(), 'SHARED_ENTRY');
      assert.match(await page.text('dialog.share-dialog--entry[open]'), /Someone has opened a door to 1985 for you\./);
      await expectButtons(page, 'dialog[open] button', ['Enter 1985', 'Explore the Room First']);
      assert.equal((await page.focused()).name, 'Enter 1985');
    });

    await step('Enter 1985 skips the call; OS reduced motion gives the still tunnel', async () => {
      await watchTunnel(page);
      await page.press('Enter');
      await page.waitState('TIME_TUNNEL');
      assert.equal(await page.evaluate(`window.__call.experience.state.shortcut`), true, 'no call on the way');
      assert.equal(await tunnelView(page), 'still card');
    });

    await step('Skip Travel lands on the 1985 board and the link keeps ?year=1985', async () => {
      await skipTravel(page, 1985);
      assert.equal(await page.evaluate(`new URLSearchParams(location.search).get('year')`), '1985');
    });

    await step('an old-style ?year=1985 link has no Day_Card', () => expectNoDayCard(page));

    await board(step, page, 1985);

    await step('a birthday link (?year=1985&for=Anna&bday=1) opens the birthday invitation', async () => {
      await openGame(page, '&year=1985&for=Anna&bday=1', { reduced: true });
      assert.equal(await page.state(), 'SHARED_ENTRY');
      await expectInvitation(page, 1985);
    });

    await step('Enter 1985 goes through the tunnel to the board with the birthday card and line', async () => {
      await page.press('Enter');
      await page.waitState('TIME_TUNNEL');
      await skipTravel(page, 1985);
      await expectCard(page, 1985, 'instant');
    });

    await step('the share dialog builds a birthday link from Birthday and a name', async () => {
      await expectShareBirthday(page, 1985, { state: (name) => `window.__call.experience.state.name === ${JSON.stringify(name)}` });
    });

    // A Gift_Link: the date is picked from data/ now, not written here.
    const pick = pickDayCardDate();
    await step(`a Gift_Link (#born=${pick.birthDate}) opens the invitation`, async () => {
      await openGame(page, `&${giftSearch(pick).slice(1)}`, { reduced: true });
      assert.equal(await page.state(), 'SHARED_ENTRY');
      await expectInvitation(page, pick.year);
    });

    await step('Enter goes to the board: the Day_Card and the cake card both show, reduced motion only fades', async () => {
      await page.press('Enter');
      await page.waitState('TIME_TUNNEL');
      await skipTravel(page, pick.year);
      await expectDayCard(page, pick);
      await expectDayCardFadesOnly(page);
      // The board's history entry keeps the fragment while the year stays.
      assert.equal(await page.evaluate(`location.hash`), `#born=${pick.birthDate}`);
      assert.equal(await page.evaluate(`new URLSearchParams(location.search).has('born')`), false);
    });

    await step('the Day_Card overlaps nothing and fits at 320x568, 390x844, 768x1024 and 1280x800', () => expectDayCardSizes(page, pick));

    await step('a Day_Card item cannot be focused or activated', () => expectDayCardInert(page));

    await giftShots(step, page, pick);

    await step('the birthday Operator line follows the Captions setting the same for a Gift_Link as for a plain birthday link', async () => {
      // Captions off, on the quick 2D page (the board code is the same).
      const seen = {};
      for (const [name, search] of [['plain', `?nowebgl&year=${pick.year}&for=Anna&bday=1`], ['gift', `?nowebgl${giftSearch(pick).replace('?', '&')}`]]) {
        await page.open(`/${search}`, { ready: 'window.__fallback', reduced: true });
        await page.evaluate(`(localStorage.setItem('dial-a-year.settings', JSON.stringify({ captions: false })), true)`);
        await page.send('Page.reload');
        await page.waitFor(`window.__fallback?.experience && document.querySelector('#settings-captions')?.getAttribute('aria-pressed') === 'false'`, { what: 'Captions Off' });
        await page.waitFor(`document.querySelector('dialog[open]') && document.activeElement?.textContent.trim() === 'Enter ${pick.year}'`, { what: 'the invitation' });
        await page.clickUntil({ name: `Enter ${pick.year}` }, `window.__fallback.experience.state.name === 'YEAR_BOARD'`);
        seen[name] = await operatorSeen(page);
      }
      assert.deepEqual(seen.gift, seen.plain);
    });

    await step('a bad link (?year=1200) shows This number cannot be reached. and drops the year', async () => {
      await openGame(page, '&year=1200');
      await page.waitFor(`document.querySelector('dialog.share-dialog--bad[open]')`, { what: 'the bad-link dialog' });
      assert.match(await page.text('dialog.share-dialog--bad[open]'), /This number cannot be reached\.\s*Dial a year between 1940 and 2025\./);
      assert.equal(await page.evaluate(`new URLSearchParams(location.search).has('year')`), false);
      assert.equal((await page.focused()).name, 'Enter the Room');
    });

    await step('Enter the Room closes the bad-link dialog', async () => {
      await page.press('Enter');
      await page.waitFor(`!document.querySelector('dialog[open]')`, { what: 'the dialog to close' });
    });

    await step('after the bad-link dialog closes, focus is on Go to the dial, not <body>', async () => {
      await expectFocus(page, `n.id === 'view-toggle'`, 'Go to the dial');
    });

    await step('Enter on Go to the dial opens the dial', async () => {
      await page.press('Enter');
      await waitDial(page);
    });

    await step('an old /app/main/?year=1987 link lands on /?year=1987 and the invitation', async () => {
      await page.open('/app/main/?quality=low&year=1987');
      assert.equal(await page.evaluate(`location.pathname + location.search`), '/?quality=low&year=1987');
      assert.equal(await page.state(), 'SHARED_ENTRY');
    });

    await reload(step, page, 1987);
  },
};
