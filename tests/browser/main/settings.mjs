// Mute, captions and reduced motion from the utility buttons, then a second
// travel that honours them (captions, reduced motion), and the
// way out: Leave the Room, then Enter the Room with sound and Skip Intro.
import assert from 'node:assert/strict';
import { callYear, chooseAndTravel, expectButtons, expectFocus, skipTravel, tunnelView, waitDial, openExit } from '../game.mjs';

const saved = (page) => page.evaluate(`JSON.parse(localStorage.getItem('dial-a-year.settings') ?? '{}')`);
const pressed = (page, id) => page.evaluate(`document.getElementById(${JSON.stringify(id)}).getAttribute('aria-pressed')`);

export default async function settings(step, page) {
  await step('Settings: Captions, Reduce Motion and Mute toggle and are saved', async () => {
    assert.equal(await pressed(page, 'settings-captions'), 'true');
    await page.click('#settings-captions');
    await page.waitFor(`document.getElementById('settings-captions').textContent === 'Captions Off'`, { what: 'Captions Off' });
    assert.equal(await pressed(page, 'settings-captions'), 'false');
    await page.click('#settings-motion');
    await page.waitFor(`document.getElementById('settings-motion').textContent === 'Enable Motion'`, { what: 'Enable Motion' });
    assert.deepEqual(await saved(page), { muted: true, captions: false, reducedMotion: true, intensity: 'standard' });
    await page.click('#settings-mute');
    await page.waitFor(`document.getElementById('settings-mute').textContent === 'Mute'`, { what: 'unmuted' });
    await page.click('#settings-mute');
    await page.waitFor(`document.getElementById('settings-mute').textContent === 'Unmute'`, { what: 'muted again' });
    assert.equal((await saved(page)).muted, true);
  });

  await step('Captions off: the next call rings without a caption', async () => {
    await page.click('#view-toggle');
    await waitDial(page);
    await callYear(page, '1985', {
      beforeSkip: async () => {
        const end = Date.now() + 6000;
        while (Date.now() < end) {
          assert.equal(await page.evaluate(`document.querySelector('.cl-caption').hidden`), true, 'no caption with captions off');
          await page.sleep(250);
        }
      },
    });
  });

  await step('Reduced motion: the tunnel is the still year card, not the vortex', async () => {
    await chooseAndTravel(page);
    assert.equal(await tunnelView(page), 'still card');
    await skipTravel(page, 1985);
  });

  await step('S09: Leave the Room returns to the title card', async () => {
    await openExit(page);
    await page.clickUntil({ name: 'Leave the Room' }, `window.__call.experience.state.name === 'ENTRY'`);
    await page.waitFor(`document.activeElement?.textContent.trim() === 'Enter the Room'`, { timeout: 15_000, what: 'focus on Enter the Room' });
    await expectButtons(page, '.en-title button', ['Enter the Room', 'Continue Muted']);
  });

  await step('S09: after Leave the Room from the board, nothing covers Enter the Room', async () => {
    await page.clickable({ name: 'Enter the Room' }, 5000);
    assert.equal(await page.evaluate(`document.querySelector('.board-scene') === null`), true, 'the board is gone');
  });

  // By keyboard: the click is checked above, this checks focus and Enter.
  await step('S01: Enter the Room turns sound on; Skip Intro goes straight to the dare', async () => {
    await page.press('Enter');
    await page.waitFor(`document.getElementById('settings-mute').textContent === 'Mute'`, { what: 'sound on' });
    await page.waitFor(`document.activeElement?.classList.contains('en-skip')`, { timeout: 15_000, what: 'focus on Skip Intro' });
    await page.press('Enter');
    await page.waitState('DARE_PROMPT', { timeout: 30_000 });
    await expectFocus(page, `n.textContent.trim() === 'Yes, I dare.'`, 'Yes, I dare.');
  });

  await step('S02: Yes, I dare. after a second entry opens the dial again', async () => {
    await page.pressUntil('Enter', `window.__call.experience.state.name === 'PHONE_READY'`);
    await waitDial(page);
  });
}
