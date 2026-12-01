// The 2D fallback in a real browser, forced with
// ?nowebgl: the loading line hands over, the title card, the typed year
// judged as at the dial, the board with its /?year= link, and a shared
// /?year= link straight to its board, and a birthday link to its board and
// card (shared/birthday.mjs), and the gift button on the title card with a
// Gift_Link's Day_Card. No 3D room is built, so it is quick.
import assert from 'node:assert/strict';
import { createChain } from './chain.mjs';
import {
  expectCard, expectDayCard, expectInvitation, expectShareBirthday, giftSearch, pickDayCardDate,
} from './shared/birthday.mjs';

const READY = 'window.__fallback';
const stateIs = (name) => `window.__fallback.experience.state.name === ${JSON.stringify(name)}`;
const year = (page) => page.evaluate(`new URLSearchParams(location.search).get('year')`);

export default {
  name: 'fallback',
  async run(t, page) {
    const step = createChain(t, page);
    await step('?nowebgl: the loading line gives way to the title card, focus on Enter the Room', async () => {
      await page.open('/?nowebgl', { ready: READY, reduced: true });
      assert.equal(await page.evaluate(`document.documentElement.dataset.boot`), 'fallback');
      assert.equal(await page.visible('.room-loading'), false);
      assert.equal(await page.visible('#scene'), false);
      await page.waitFor(`document.activeElement?.className === 'en-enter'`, { what: 'focus on Enter the Room' });
    });

    await step('Continue Muted opens the year panel, focus in the field', async () => {
      await page.click('.en-muted');
      await page.waitFor(`document.activeElement?.id === 'fb-year'`, { what: 'focus in the year field' });
      assert.match(await page.text('.fb-dead'), /^The line is dead\./);
    });

    await step('a typed 1200 gets the dial\'s Operator line and the range hint', async () => {
      await page.type('1200');
      await page.press('Enter');
      await page.waitFor(`document.querySelector('.fb-line').textContent.startsWith('HOW DARE YOU CALL BEFORE 1940?')`,
        { what: 'OP_OLD_01' });
      assert.equal(await page.text('.fb-status'), 'Choose a year from 1940 to 2025.');
      assert.equal(await page.evaluate(stateIs('PHONE_READY')), true);
    });

    await step('a typed 1985 goes on to the board, and the link is /?year=1985', async () => {
      await page.evaluate(`document.getElementById('fb-year').select()`);
      await page.type('1985');
      await page.press('Enter');
      await page.waitFor(stateIs('YEAR_BOARD'), { timeout: 30_000, what: 'the 1985 board' });
      assert.equal(await year(page), '1985');
    });

    await step('a shared /?year=1985 link opens the invitation; Enter 1985 goes to the board', async () => {
      await page.open('/?nowebgl&year=1985', { ready: READY, reduced: true });
      assert.equal(await page.evaluate(stateIs('SHARED_ENTRY')), true);
      await page.waitFor(`document.activeElement?.textContent.trim() === 'Enter 1985'`, { what: 'focus on Enter 1985' });
      await page.press('Enter');
      await page.waitFor(stateIs('YEAR_BOARD'), { timeout: 30_000, what: 'the shared board' });
      assert.equal(await year(page), '1985');
    });

    // On the wide board (1280 × 800), where the card has its own seat.
    await step('a birthday link (?year=1969&for=Anna&bday=1) opens the birthday invitation', async () => {
      await page.open('/?nowebgl&year=1969&for=Anna&bday=1', { ready: READY, reduced: true, width: 1280, height: 800 });
      assert.equal(await page.evaluate(stateIs('SHARED_ENTRY')), true);
      await expectInvitation(page, 1969);
    });

    await step('Enter 1969 goes to the kodachrome board with the birthday card, covering no pin', async () => {
      await page.waitFor(`document.activeElement?.textContent.trim() === 'Enter 1969'`, { what: 'focus on Enter 1969' });
      await page.press('Enter');
      await page.waitFor(stateIs('YEAR_BOARD'), { timeout: 30_000, what: 'the 1969 board' });
      await expectCard(page, 1969, 'kodachrome');
    });

    await step('the share dialog builds a birthday link here too', async () => {
      await expectShareBirthday(page, 1969, { state: stateIs });
    });

    await step('the gift button on the title card opens the Gift_Flow without starting the call', async () => {
      await page.open('/?nowebgl', { ready: READY, reduced: true });
      await page.waitFor(`document.activeElement?.className === 'en-enter'`, { what: 'focus on Enter the Room' });
      assert.equal(await page.visible('.en-gift'), true, 'the gift button shows on the title card');
      assert.equal(await page.text('.en-gift'), 'Gift a birth year');
      await page.clickUntil('.en-gift', `document.querySelector('dialog.share-dialog--gift[open]')`);
      assert.equal(await page.evaluate(stateIs('ENTRY')), true, 'the call did not start');
      assert.equal(await page.evaluate(`document.querySelector('.en-title')?.dataset.leaving ?? null`), null, 'the title card stays');
    });

    await step('Close returns focus to the gift button; the gift button then opens it again, and Escape returns focus too', async () => {
      await page.clickUntil({ name: 'Close' }, `!document.querySelector('dialog[open]')`);
      await page.waitFor(`document.activeElement?.classList.contains('en-gift')`, { what: 'focus back on the gift button' });
      await page.press('Enter');
      await page.waitFor(`document.querySelector('dialog.share-dialog--gift[open]')`, { what: 'the gift dialog again' });
      await page.pressUntil('Escape', `!document.querySelector('dialog[open]')`);
      await page.waitFor(`document.activeElement?.classList.contains('en-gift')`, { what: 'focus back on the gift button' });
      assert.equal(await page.evaluate(stateIs('ENTRY')), true, 'the call never started');
    });

    // The same date as the 3D page's Gift_Link (shared-links.browser.mjs).
    const pick = pickDayCardDate();
    await step(`a ?nowebgl Gift_Link (#born=${pick.birthDate}) shows the same Day_Card items, dates and wording`, async () => {
      await page.open(`/?nowebgl${giftSearch(pick).replace('?', '&')}`, { ready: READY, reduced: true, width: 1280, height: 800 });
      await page.waitFor(`document.activeElement?.textContent.trim() === 'Enter ${pick.year}'`, { what: `focus on Enter ${pick.year}` });
      await page.press('Enter');
      await page.waitFor(stateIs('YEAR_BOARD'), { timeout: 30_000, what: 'the board' });
      await expectDayCard(page, pick);
    });
  },
};
