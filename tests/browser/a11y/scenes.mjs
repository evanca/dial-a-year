// Every scene of the 3D game, S01 to S09, played by keyboard alone (no
// click anywhere): Tab, Enter, Escape and the number keys. Each scene is
// audited (axe, contrast, target size), walked with Tab where it waits for
// the player, and shot at 320 px and 200% zoom. Then a shared /?year=1985
// link for S08's invitation, which needs its own load. S06 passes too fast
// to audit here; flashes.mjs audits it held still.
import assert from 'node:assert/strict';
import { createChain } from '../chain.mjs';
import { dialKeys, openGame, waitDial } from '../game.mjs';
import { inspect, verdicts } from './inspect.mjs';
import { createReport } from './report.mjs';

const stateIs = (name) => `window.__call.experience.state.name === ${JSON.stringify(name)}`;
const focusName = (page) => page.focused().then((f) => f?.name ?? null);

// Tab until `check` (an expression on `n`, the focused node) holds.
async function tabTo(page, check, what, max = 30) {
  for (let i = 0; i < max; i++) {
    if (await page.evaluate(`(() => { const n = document.activeElement; return Boolean(n && (${check})); })()`)) return;
    await page.press('Tab');
    await page.sleep(150);
  }
  assert.fail(`Tab never reached ${what}; focus is on ${JSON.stringify(await page.focused())}`);
}

// One Escape (a second, while the dialog fades in, would close it). Returns
// whether the exit dialog opened, and where the page was if not.
export async function escapeOpensExit(page, stateIs) {
  await page.press('Escape');
  try {
    await page.waitFor(`${stateIs('EXIT_PROMPT')} && document.querySelector('dialog[open] .ex-btn')`, { timeout: 15_000 });
    return { ok: true };
  } catch {
    const where = await page.evaluate(`({ state: (window.__call ?? window.__fallback ?? { experience: window.__experience }).experience.state.name,
      dialogs: [...document.querySelectorAll('dialog[open]')].map((d) => d.className),
      focus: document.activeElement?.outerHTML.slice(0, 80) })`);
    return { ok: false, where };
  }
}

export default {
  name: 'a11y scenes',
  async run(t, page) {
    const step = createChain(t, page);
    const report = createReport('scenes');

    await step('S01: the game loads on the title card', () => openGame(page));
    await inspect(step, page, report, 'S01 title card', { shots: 'S01-title' });

    await step('S01 → S02: Tab to Continue Muted, Enter, the dare opens', async () => {
      await tabTo(page, `n.textContent.trim() === 'Continue Muted'`, 'Continue Muted');
      await page.press('Enter');
      await page.waitFor(`${stateIs('DARE_PROMPT')} && document.querySelector('dialog.share-dialog--dare[open]')`,
        { timeout: 60_000, what: 'the dare' });
    });
    await inspect(step, page, report, 'S02 dare', { shots: 'S02-dare' });

    await step("S02: Tab to No, I'm scared., Enter gives the coward branch", async () => {
      await tabTo(page, `n.textContent.trim() === "No, I'm scared."`, "No, I'm scared.");
      await page.pressUntil('Enter', stateIs('COWARD_RESPONSE'));
      await page.waitFor(`document.querySelector('dialog[open] .ex-btn--primary')?.textContent === "Fine! I'll do it."`, { what: 'the retry button' });
    });
    await inspect(step, page, report, 'S02 coward', { shots: 'S02-coward' });

    await step("S02: Enter on Fine! I'll do it. opens the dial", async () => {
      await tabTo(page, `n.textContent.trim() === "Fine! I'll do it."`, "Fine! I'll do it.");
      await page.pressUntil('Enter', stateIs('PHONE_READY'));
      await waitDial(page);
    });
    await inspect(step, page, report, 'S03 dial', { shots: 'S03-dial' });

    await step('S03: a number key on Settings is not dialled; back in the panel it is', async () => {
      const digits = `[...document.querySelectorAll('#year-buffer span')].map((s) => s.textContent).join('')`;
      await tabTo(page, `n.id === 'settings-open'`, 'Settings');
      await page.press('7');
      await page.sleep(1500);
      assert.equal(await page.evaluate(digits), '', 'no digit from the Settings button');
      await tabTo(page, `document.getElementById('dial-panel').contains(n)`, 'the dial panel');
    });

    await step('S03: 2050 on the number keys plays the future reaction and its line', async () => {
      await dialKeys(page, '2050');
      await page.waitFor(`!document.querySelector('.whisper').hidden && document.getElementById('dial-status').textContent !== ''`,
        { what: 'the Operator line' });
    });
    await inspect(step, page, report, 'S03 rejection line', { walk: false });

    await step('S03: Tab to Type a year, Enter opens the field', async () => {
      await page.waitFor(`document.getElementById('dial-status').textContent === ''`, { timeout: 30_000, what: 'the rejection to settle' });
      await tabTo(page, `n.id === 'type-toggle'`, 'Type a year');
      await page.press('Enter');
      await page.waitFor(`!document.getElementById('type-form').hidden && document.activeElement?.id === 'type-input'`, { what: 'the typed field' });
    });
    await inspect(step, page, report, 'S03 typed field', { shots: 'S03-typed' });

    await step('S03 → S04: 1985 typed and Enter opens the final warning', async () => {
      await page.type('1985');
      await page.press('Enter');
      await page.waitFor(`document.querySelector('dialog.share-dialog--call[open]') && ${stateIs('PHONE_READY')} === false`,
        { timeout: 30_000, what: 'the final warning' });
      await page.waitFor(`document.activeElement.textContent.trim() === 'Call the Number'`, { what: 'focus on Call the Number' });
    });
    await inspect(step, page, report, 'S04 final warning', { shots: 'S04-warning' });

    await step('S05: Enter on Call the Number rings the line', async () => {
      await page.waitFor(`document.activeElement.textContent.trim() === 'Call the Number'`, { what: 'focus on Call the Number' });
      await page.pressUntil('Enter', stateIs('CALL_CONNECTING'));
      await page.waitFor(`!document.querySelector('.cl-caption').hidden`, { timeout: 15_000, what: 'the ring caption' });
    });

    // The ringing, the chosen lines and the tunnel each last seconds, less
    // than an audit takes in software WebGL: the tunnel is audited frozen in
    // flashes.mjs instead, and these are only played by keyboard here.
    await step('S05: while it rings, Tab reaches Skip', () => tabTo(page, `n.classList.contains('cl-skip')`, 'Skip'));

    await step('S05: Enter on Skip reaches the caller', async () => {
      if (await page.evaluate(stateIs('CALL_CONNECTING'))) {
        await tabTo(page, `n.classList.contains('cl-skip')`, 'Skip');
        await page.pressUntil('Enter', `${stateIs('CALL_CONNECTING')} === false`);
      }
      await page.waitState('CALLER_PROMPT', { timeout: 30_000 });
      await page.waitFor(`document.querySelector('dialog[open] .ex-btn--primary')?.disabled === false
        && document.querySelector('dialog[open] .ex-btn--primary')?.getAttribute('aria-disabled') !== 'true'`, { what: 'the question buttons' });
    });
    await inspect(step, page, report, 'S05 caller', { shots: 'S05-caller' });

    await step('S05: Enter on I am the chosen one! starts the lines', async () => {
      await tabTo(page, `n.textContent.trim() === 'I am the chosen one!'`, 'I am the chosen one!');
      await page.pressUntil('Enter', stateIs('CHOSEN_CONFIRMED'));
    });

    await step('S06 → S07: the tunnel plays with focus on Skip Travel; Escape skips it, focus on the board title', async () => {
      await page.waitState('TIME_TUNNEL', { timeout: 60_000 });
      await page.waitFor(`document.querySelector('.tn-root')?.dataset.tunnel === 'playing'`, { timeout: 120_000, what: 'the tunnel to play' });
      assert.equal(await page.evaluate(`document.activeElement?.classList.contains('tn-skip')`), true);
      await page.press('Escape');
      await page.waitFor(`${stateIs('YEAR_BOARD')} && document.querySelector('button.open') && !document.querySelector('[data-state="loading"]')`,
        { timeout: 60_000, what: 'the 1985 board' });
      await page.waitFor(`document.activeElement?.id === 'board-title'`, { timeout: 10_000, what: 'focus on the board title' });
    });
    await inspect(step, page, report, 'S07 board (3D game)', { shots: 'S07-board-3d' });

    await step('S09: Escape on the board opens the exit dialog', async () => {
      const { ok, where } = await escapeOpensExit(page, stateIs);
      assert.ok(ok, `no exit dialog: ${JSON.stringify(where)}`);
    });
    await inspect(step, page, report, 'S09 exit (3D game)', { shots: 'S09-exit' });
    await step('S09: Escape on the exit dialog stays on the board', async () => {
      await page.press('Escape');
      await page.waitFor(`${stateIs('YEAR_BOARD')} && !document.querySelector('dialog[open]')`, { what: 'back on the board' });
    });

    await step('S07: Tab to a pin, Enter opens its panel; Escape returns to the pin', async () => {
      await tabTo(page, `n.matches('button.open')`, 'a pin');
      const pin = await focusName(page);
      await page.pressUntil('Enter', `${stateIs('ARTIFACT_OPEN')} && document.querySelector('dialog.artifact-panel[open]')`);
      await page.pressUntil('Escape', stateIs('YEAR_BOARD'));
      await page.waitFor(`document.activeElement?.matches('button.open')`, { what: 'focus back on the pin' });
      assert.equal(await focusName(page), pin);
    });

    // Recorded, not asserted, so the walk goes on either way.
    await step('S09: after the panel closes, Escape on the board is recorded', async () => {
      const { ok, where } = await escapeOpensExit(page, stateIs);
      report.scene('S09 exit (3D game)', { escapeAfterPanel: ok ? 'opens the exit dialog' : `nothing: ${JSON.stringify(where)}` });
      if (!ok) {
        await tabTo(page, `n.matches('button.room-btn')`, 'Hang up');
        await page.press('Enter');
      }
      await page.waitFor(`${stateIs('EXIT_PROMPT')} && document.querySelector('dialog[open] .ex-btn')`, { timeout: 20_000, what: 'the exit dialog' });
    });

    await step('S09 → S01: Tab to Leave the Room, Enter returns to the title card', async () => {
      await tabTo(page, `n.textContent.trim() === 'Leave the Room'`, 'Leave the Room');
      await page.pressUntil('Enter', stateIs('ENTRY'));
      await page.waitFor(`document.activeElement?.textContent.trim() === 'Enter the Room'`, { timeout: 15_000, what: 'focus on Enter the Room' });
    });

    await step('S08: a shared /?year=1985 link opens the invitation', async () => {
      await openGame(page, '&year=1985');
      await page.waitFor(`${stateIs('SHARED_ENTRY')} && document.querySelector('dialog.share-dialog--entry[open]')`, { what: 'the invitation' });
    });
    await inspect(step, page, report, 'S08 shared invitation', { shots: 'S08-invitation' });

    await verdicts(step, report);
  },
};
