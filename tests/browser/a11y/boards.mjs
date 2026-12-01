// The corkboard in each decade skin, through the board review (?board=YYYY:
// the real board, panel, share and exit dialogs with no 3D room behind, so
// each year loads in seconds): 1955, 1969, 1985, 1999 and 2010. On every
// board a pin's artifact panel; on 1985 also Settings, the invitation
// (share) dialog and the S09 exit dialog, each with its Escape.
import assert from 'node:assert/strict';
import { createChain } from '../chain.mjs';
import { inspect, verdicts } from './inspect.mjs';
import { escapeOpensExit } from './scenes.mjs';
import { createReport } from './report.mjs';
import { frames } from './shots.mjs';

export const SKIN_YEARS = [1955, 1969, 1985, 1999, 2010];
const state = (name) => `window.__experience.state.name === ${JSON.stringify(name)}`;
const READY = `${state('YEAR_BOARD')} && document.querySelector('button.open')
  && !document.querySelector('[data-state="loading"]')`;

async function escapeBack(page, what, focusCheck) {
  await page.pressUntil('Escape', `${state('YEAR_BOARD')} && !document.querySelector('dialog[open]')`);
  await page.waitFor(`(() => { const n = document.activeElement; return ${focusCheck}; })()`,
    { timeout: 10_000, what: `focus back on ${what}` });
}

// The prices footnote covers no card, the board scrolled top to
// bottom: returns each overlap as "scrollTop: card".
const FOOTNOTE_OVERLAPS = `(() => {
  const note = document.querySelector('.footnote');
  if (!note || note.hidden || !note.textContent) return [];
  const f = note.getBoundingClientRect();
  const scene = document.querySelector('.board-scene');
  const s = scene.getBoundingClientRect();
  // A card shows only inside the scene's box, which clips its scrolling.
  return [...document.querySelectorAll('.slot, .tag')].filter((n) => {
    const r = n.getBoundingClientRect();
    const top = Math.max(r.top, s.top), bottom = Math.min(r.bottom, s.bottom);
    return Math.min(r.right, f.right) - Math.max(r.left, f.left) > 0 && Math.min(bottom, f.bottom) - Math.max(top, f.top) > 0;
  }).map((n) => scene.scrollTop + ': ' + (n.querySelector('button.open')?.textContent.trim() ?? n.className));
})()`;

async function footnoteOverlaps(page) {
  const found = [];
  const max = await page.evaluate(`(() => { const s = document.querySelector('.board-scene');
    return getComputedStyle(s).overflowY === 'hidden' ? 0 : s.scrollHeight - s.clientHeight; })()`);
  for (let y = 0; ; y = Math.min(max, y + 120)) {
    await page.evaluate(`(document.querySelector('.board-scene').scrollTop = ${y}, true)`);
    await frames(page);
    await frames(page);
    found.push(...await page.evaluate(FOOTNOTE_OVERLAPS));
    if (y >= max) break;
  }
  await page.evaluate(`(document.querySelector('.board-scene').scrollTop = 0, true)`);
  return found;
}

async function escapeToExit(page) {
  const { ok, where } = await escapeOpensExit(page, state);
  assert.ok(ok, `no exit dialog: ${JSON.stringify(where)}`);
}

export default {
  name: 'a11y boards',
  async run(t, page) {
    const step = createChain(t, page);
    const report = createReport('boards');
    for (const year of SKIN_YEARS) {
      await step(`${year} board opens`, async () => {
        await page.open(`/?board=${year}`, { ready: READY });
        report.scene(`S07 board ${year}`, { skin: await page.evaluate(`document.querySelector('[data-skin]')?.dataset.skin`) });
      });
      await inspect(step, page, report, `S07 board ${year}`, { shots: `board-${year}` });

      await step(`${year}: the prices footnote covers no card, scrolled or wide`, async () => {
        assert.deepEqual(await footnoteOverlaps(page), [], 'at 800×560');
        await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
        await page.waitFor(`getComputedStyle(document.querySelector('.board-scene')).overflowY === 'hidden'`, { what: 'the wide board' });
        await page.sleep(600);
        assert.deepEqual(await footnoteOverlaps(page), [], 'at 1280×800');
        await page.send('Emulation.setDeviceMetricsOverride', { width: 800, height: 560, deviceScaleFactor: 1, mobile: false });
        await frames(page);
      });

      await step(`${year}: the first pin opens its artifact panel`, async () => {
        await page.evaluate(`(document.querySelector('button.open').focus(), true)`);
        await page.pressUntil('Enter', `${state('ARTIFACT_OPEN')} && document.querySelector('dialog.artifact-panel[open]')`);
      });
      await inspect(step, page, report, `S07 panel ${year}`, { shots: year === 1985 ? 'panel-1985' : null });
      await step(`${year}: Escape closes the panel, focus back on its pin`, () => escapeBack(page, 'the pin', `n.matches('button.open')`));
    }

    await step('1985 again for the exit, Settings and share', () => page.open('/?board=1985', { ready: READY }));

    await step('S09: Escape on the board opens the exit dialog', () => escapeToExit(page));
    await inspect(step, page, report, 'S09 exit', { shots: 'exit' });
    await step('S09: Escape on the exit dialog stays in 1985, focus not lost', () => escapeBack(page, 'the board', `n !== document.body`));

    await step('Settings opens from the utility cluster', async () => {
      await page.clickUntil('#settings-open', `document.querySelector('dialog.settings-dialog[open]')`);
    });
    await inspect(step, page, report, 'Settings', { shots: 'settings' });
    await step('Settings: Escape closes it, focus back on Settings', async () => {
      await page.press('Escape');
      await page.waitFor(`!document.querySelector('dialog.settings-dialog[open]')`, { what: 'Settings to close' });
      assert.equal((await page.focused()).id, 'settings-open');
    });

    await step('S08: Share opens the invitation dialog', async () => {
      await page.clickUntil('button.share', `${state('SHARE_PROMPT')} && document.querySelector('dialog.share-dialog--invite[open]')`);
    });
    await inspect(step, page, report, 'S08 invitation (share)', { shots: 'share' });
    await step('S08: Escape closes the invitation, focus back on Share', () => escapeBack(page, 'Share', `n.matches('button.share')`));

    // Recorded, not asserted.
    await step('S09: after the invitation closes, Escape on the board is recorded', async () => {
      const { ok, where } = await escapeOpensExit(page, state);
      report.scene('S09 exit', { escapeAfterShare: ok ? 'opens the exit dialog' : `nothing: ${JSON.stringify(where)}` });
    });

    await verdicts(step, report);
  },
};
