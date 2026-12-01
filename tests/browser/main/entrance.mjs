// S01 title card and S02 dare, keyboard first,
// and the coward's way out: Leave the Room back to S01.
import assert from 'node:assert/strict';
import { PRIMARY, SECONDARY, expectButtons, expectFocus, focusInDial, waitDial } from '../game.mjs';

export default async function entrance(step, page) {
  await step('S01: the title card offers Enter the Room and Continue Muted, focus on Enter', async () => {
    assert.equal(await page.state(), 'ENTRY');
    await expectButtons(page, '.en-title button', ['Enter the Room', 'Continue Muted']);
    assert.equal((await page.focused()).name, 'Enter the Room');
    assert.equal(await page.text('#settings-mute'), 'Unmute', 'sound is off before any choice');
  });

  await step('S01: keyboard only, Tab then Enter on Continue Muted enters the room muted', async () => {
    await page.press('Tab');
    assert.equal((await page.focused()).name, 'Continue Muted');
    await page.press('Enter');
    await page.waitFor(`window.__call.experience.state.name !== 'ENTRY'`, { what: 'the room to start' });
    assert.equal(await page.text('#settings-mute'), 'Unmute', 'Continue Muted keeps sound off');
  });

  await step('S02: the seven words form, then the dare with focus on Yes, I dare.', async () => {
    await page.waitState('DARE_PROMPT', { timeout: 60_000 });
    await page.waitFor(`document.querySelector('dialog.share-dialog--dare[open]')`, { what: 'the dare dialog' });
    assert.match(await page.text('dialog.share-dialog--dare[open]'), /Will you dare to call the past\?/);
    await expectButtons(page, 'dialog[open] .dr-actions button', ['Yes, I dare.', "No, I'm scared."]);
    await expectFocus(page, `n.textContent.trim() === 'Yes, I dare.'`, 'Yes, I dare.');
  });

  await step("S02: No, I'm scared. gives YOU. COWARD! with retry and exit", async () => {
    await page.clickUntil(SECONDARY, `window.__call.experience.state.name === 'COWARD_RESPONSE'`);
    await page.waitFor(`[...document.querySelectorAll('[aria-live]')].some((n) => n.textContent.includes('YOU. COWARD!'))`,
      { what: 'the taunt' });
    await page.waitFor(`document.querySelector(${JSON.stringify(PRIMARY)})?.textContent === "Fine! I'll do it."`, { what: 'the retry button' });
    await expectButtons(page, 'dialog[open] .dr-actions button', ["Fine! I'll do it.", 'Leave the Room']);
  });

  await step('S02: Escape in the coward branch returns to the dare', async () => {
    await page.pressUntil('Escape', `window.__call.experience.state.name === 'DARE_PROMPT'`);
    await expectFocus(page, `n.textContent.trim() === 'Yes, I dare.'`, 'Yes, I dare.');
  });

  await step('S02: Leave the Room in the coward branch returns to the title card', async () => {
    await page.clickUntil(SECONDARY, `window.__call.experience.state.name === 'COWARD_RESPONSE'`);
    await page.waitFor(`document.querySelector(${JSON.stringify(PRIMARY)})?.textContent === "Fine! I'll do it."`, { what: 'the retry button' });
    await page.clickUntil({ name: 'Leave the Room' }, `window.__call.experience.state.name === 'ENTRY'`);
    await page.waitFor(`document.activeElement?.textContent.trim() === 'Enter the Room'`, { timeout: 15_000, what: 'focus on Enter the Room' });
    await expectButtons(page, '.en-title button', ['Enter the Room', 'Continue Muted']);
    assert.equal(await page.visible('dialog.share-dialog--dare[open]'), false, 'the dare is gone');
  });

  await step('S01: Continue Muted again, Skip Intro goes straight back to the dare', async () => {
    await page.click({ name: 'Continue Muted' });
    await page.waitFor(`document.activeElement?.classList.contains('en-skip')`, { timeout: 15_000, what: 'focus on Skip Intro' });
    await page.press('Enter');
    await page.waitState('DARE_PROMPT', { timeout: 30_000 });
    await expectFocus(page, `n.textContent.trim() === 'Yes, I dare.'`, 'Yes, I dare.');
    assert.equal(await page.text('#settings-mute'), 'Unmute', 'still muted');
  });

  await step('S02: Enter on Yes, I dare. opens the dial', async () => {
    await page.pressUntil('Enter', `window.__call.experience.state.name === 'PHONE_READY'`);
    await waitDial(page);
    await expectFocus(page, focusInDial, 'the dial');
    assert.equal(await page.text('#year-range'), 'Choose a year from 1940 to 2025.');
  });
}
