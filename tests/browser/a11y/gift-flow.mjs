// The gift flow with the accessibility audit: the Gift_Flow with a
// valid date and its link, the Gift_Preview open, and a Recipient_Board
// opened from a Gift_Link with a Day_Card. All on the 2D page (?nowebgl),
// which builds the same dialogs and the same board without the 3D room.
//   npm run test:browser -- --only "a11y gift-flow"
// Each scene is audited with axe (AXE_TAGS) at 320 and 390 px wide: no
// violation, no sideways scroll, every control reachable by scrolling, no
// text cut off. A keyboard-only walk, 24 px targets, reduced motion and
// "not by colour or sound alone" follow.
import assert from 'node:assert/strict';
import { createChain } from '../chain.mjs';
import { runAxe } from '../../../tools/browser/axe.mjs';
import { expectDayCard, expectDayCardFadesOnly, expectDayCardInert, giftSearch, pickDayCardDate, typeBirthDate } from '../shared/birthday.mjs';
import { audit, settle } from './audit.mjs';
import { inspect, verdicts } from './inspect.mjs';
import { PROBE } from './reflow.mjs';
import { createReport } from './report.mjs';

const READY = 'window.__fallback';
const GIFT = 'dialog.share-dialog--gift[open]';
const WIDTHS = [320, 390];
// A pin's title tape is a button the board already has (19 px tall); the Day_Card adds no control.
const BOARD_OWN_TAPE = /^button\.open /;
const stateIs = (name) => `window.__fallback.experience.state.name === ${JSON.stringify(name)}`;

// Tab until the focused node matches `check` (an expression on `n`).
async function tabTo(page, check, what, max = 40) {
  for (let i = 0; i < max; i++) {
    if (await page.evaluate(`(() => { const n = document.activeElement; return Boolean(n && (${check})); })()`)) return;
    await page.press('Tab');
    await page.sleep(120);
  }
  assert.fail(`Tab never reached ${what}; focus is on ${JSON.stringify(await page.focused())}`);
}

// Fades of 150 ms or less, or nothing, inside `selector`.
const MOTION = (selector) => `(() => {
  const bad = [];
  for (const a of document.querySelector(${JSON.stringify(selector)}).getAnimations({ subtree: true })) {
    const props = new Set(a.effect.getKeyframes().flatMap((k) => Object.keys(k)).filter((k) => !['offset', 'easing', 'composite', 'computedOffset'].includes(k)));
    const ms = a.effect.getComputedTiming().endTime;
    if ([...props].some((p) => p !== 'opacity') || ms > 150) bad.push([...props].join('+') + ' ' + ms + 'ms');
  }
  return bad;
})()`;

// The scene at 320 and 390 px wide: axe finds nothing, no sideways scroll,
// every control reachable and uncovered, no cut-off text (the reflow probe).
// `ignore`: findings that are the board's own design, not the gift's (a pin's
// headline is clamped to 2 or 3 lines with an ellipsis; the whole text is in
// its artifact panel).
async function narrow(step, page, report, scene, { ignore = null, ignoreSmall = null } = {}) {
  for (const width of WIDTHS) {
    await step(`${scene}: ${width} px wide has no axe violation, no overflow, no cut-off text`, async () => {
      try {
        await page.send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: false });
        await settle(page, { ms: 1000 });
        const { violations } = await runAxe(page);
        assert.deepEqual(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`), [], 'axe');
        assert.deepEqual((await page.evaluate(PROBE)).filter((issue) => !ignore?.test(issue)), [], 'overflow, reach, cut-off');
        const entry = await audit(page, report, `${scene} ${width}px`);
        // A message radio is 18 px but sits in a label that takes the click
        // (WCAG 2.5.8 counts that whole slip): it passes when its label is 24 px.
        const slips = await page.evaluate(`[...document.querySelectorAll('.sd-msg-radio')].every((r) => {
          const b = r.closest('label').getBoundingClientRect(); return b.width >= 24 && b.height >= 24; })`);
        assert.equal(slips, true, 'each message slip is at least 24×24 px');
        entry.smallTargets = entry.smallTargets.filter((s) => !(slips && s.startsWith('input.sd-msg-radio')) && !ignoreSmall?.test(s));
        report.scene(`${scene} ${width}px`, { smallTargets: entry.smallTargets });
        assert.deepEqual(entry.smallTargets, [], 'controls under 24×24 px');
      } finally {
        await page.send('Emulation.setDeviceMetricsOverride', { width: 800, height: 560, deviceScaleFactor: 1, mobile: false });
        await settle(page, { ms: 600 });
      }
    });
  }
}

export default {
  name: 'a11y gift-flow',
  async run(t, page) {
    const step = createChain(t, page);
    const report = createReport('gift-flow');
    const pick = pickDayCardDate();

    await step('?nowebgl opens on the title card, reduced motion on', async () => {
      await page.open('/?nowebgl', { ready: READY, reduced: true });
      await page.waitFor(`document.activeElement?.className === 'en-enter'`, { what: 'focus on Enter the Room' });
    });

    await step('keyboard only: Tab reaches Gift a birth year, Enter opens it with focus in the date field', async () => {
      await tabTo(page, `n.classList.contains('en-gift')`, 'the gift button');
      await page.press('Enter');
      await page.waitFor(`document.querySelector(${JSON.stringify(GIFT)}) && document.activeElement?.id === 'gift-flow-date'`, { what: 'focus in the date field' });
      assert.equal(await page.evaluate(stateIs('ENTRY')), true, 'opening the gift does not start the call');
      assert.equal(await page.evaluate(`document.querySelector('${GIFT} .sd-link').disabled`), true, 'no link yet');
    });

    await step('keyboard only: the typed date shows the link', async () => {
      await typeBirthDate(page, pick.birthDate);
      await page.waitFor(`document.querySelector('${GIFT} .sd-link')?.value.includes('born=${pick.birthDate}')`, { what: 'the link' });
    });

    await step('reduced motion: the Gift_Flow only fades, in 150 ms or less', async () => {
      assert.deepEqual(await page.evaluate(MOTION(GIFT)), []);
    });
    await inspect(step, page, report, 'Gift_Flow with a valid date', { shots: 'gift-flow', baseline: true });
    await narrow(step, page, report, 'Gift_Flow with a valid date');

    await step('keyboard only: Tab to Preview Invitation, Enter opens the Gift_Preview', async () => {
      await tabTo(page, `n.classList.contains('sd-pencil') && n.textContent === 'Preview Invitation'`, 'Preview Invitation');
      await page.press('Enter');
      await page.waitFor(`document.querySelector('${GIFT} .gift-preview')?.checkVisibility()`, { what: 'the preview' });
      assert.equal((await page.focused()).name, 'Close Preview', 'focus stays on the toggle');
      assert.equal(await page.evaluate(`[...document.querySelectorAll('.gift-preview button')].every((b) => b.disabled && b.tabIndex === -1)`), true, 'the preview does nothing');
    });
    await inspect(step, page, report, 'Gift_Preview open', { shots: 'gift-preview', baseline: true });
    await narrow(step, page, report, 'Gift_Preview open');

    await step('keyboard only: Tab to Copy Invitation Link, Enter says it is copied (in words)', async () => {
      await tabTo(page, `n.textContent === 'Copy Invitation Link'`, 'Copy Invitation Link');
      await page.press('Enter');
      await page.waitFor(`/copied|Unable to copy/.test(document.querySelector('${GIFT} .sd-status-text')?.textContent)`, { what: 'the copy status' });
      assert.equal(await page.text(`${GIFT} .sd-status-text`), 'Invitation link copied.');
    });

    await step('keyboard only: Escape closes the gift dialog and focus returns to the gift button; the call did not start', async () => {
      await page.pressUntil('Escape', `!document.querySelector('dialog[open]')`);
      await page.waitFor(`document.activeElement?.classList.contains('en-gift')`, { what: 'focus back on the gift button' });
      assert.equal(await page.evaluate(`document.querySelector('.en-title')?.dataset.leaving ?? null`), null, 'the title card did not leave');
    });

    await step('not by colour alone: a date out of range shows its words, role=alert, and withholds the link', async () => {
      await page.press('Enter');
      await page.waitFor(`document.activeElement?.id === 'gift-flow-date'`, { what: 'focus in the date field' });
      await page.evaluate(`(() => { const d = document.getElementById('gift-flow-date'); d.value = '1939-05-05'; d.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
      assert.equal(await page.text(`${GIFT} .sd-error`), '', 'nothing is announced while typing');
      await page.evaluate(`(() => { document.getElementById('gift-flow-date').dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
      assert.equal(await page.text(`${GIFT} .sd-error`), 'The year must be from 1940 to 2025.');
      assert.equal(await page.evaluate(`document.querySelector('${GIFT} .sd-error').getAttribute('role')`), 'alert');
      assert.equal(await page.evaluate(`document.querySelector('${GIFT} .sd-link').value`), '', 'no link');
      assert.equal(await page.evaluate(`[...document.querySelectorAll('${GIFT} button')].filter((b) => b.disabled).map((b) => b.textContent)`).then((l) => l.includes('Copy Invitation Link')), true);
    });
    await inspect(step, page, report, 'Gift_Flow with a date error', { walk: false });

    await step('not by sound alone: the gift dialog has no audio and no video; it shows its status as text', async () => {
      assert.equal(await page.evaluate(`document.querySelectorAll('${GIFT} audio, ${GIFT} video').length`), 0);
      assert.equal(await page.evaluate(`document.querySelector('${GIFT} .sd-status').getAttribute('role')`), 'status');
      await page.pressUntil('Escape', `!document.querySelector('dialog[open]')`);
    });

    await step('a Gift_Link opens the invitation, then the Recipient_Board with a Day_Card', async () => {
      await page.open(`/?nowebgl${giftSearch(pick).replace('?', '&')}`, { ready: READY, reduced: true });
      await page.waitFor(`${stateIs('SHARED_ENTRY')} && document.activeElement?.textContent.trim() === 'Enter ${pick.year}'`, { what: 'the invitation' });
      await page.press('Enter');
      await page.waitFor(`${stateIs('YEAR_BOARD')} && document.querySelector('button.open') && !document.querySelector('[data-state="loading"]')`, { timeout: 30_000, what: 'the board' });
      await expectDayCard(page, pick);
    });
    await step('reduced motion: the Day_Card only fades', () => expectDayCardFadesOnly(page));
    await step('the Day_Card is plain text: no tab stop, a click does nothing', () => expectDayCardInert(page));
    await step('the exact match is said in words, not by a mark alone', async () => {
      assert.equal(await page.text(`.day-card__exact`), 'on the day you were born');
    });
    await inspect(step, page, report, 'Recipient_Board with a Day_Card', { shots: 'gift-board', baseline: true });
    await narrow(step, page, report, 'Recipient_Board with a Day_Card', { ignore: /^text cut off: p\.\S*clamp\d/, ignoreSmall: BOARD_OWN_TAPE });

    await step('verdict: no control under 24×24 px in the gift scenes', () => {
      const small = Object.entries(report.data.scenes).flatMap(([scene, e]) => (e.smallTargets ?? []).filter((s) => !s.startsWith('input.sd-msg-radio') && !BOARD_OWN_TAPE.test(s)).map((s) => `${scene}: ${s}`));
      assert.deepEqual(small, []);
    });
    await verdicts(step, report);
  },
};
