// S05 call, S06 tunnel, first travel in full motion with captions on.
import assert from 'node:assert/strict';
import { PRIMARY, callYear, expectButtons, chooseAndTravel, readDial, skipTravel, tunnelView, waitDial } from '../game.mjs';

export default async function call(step, page) {
  await step('S05: Call the Number rings with a caption, Skip reaches the caller', async () => {
    await callYear(page, '1985', {
      beforeSkip: () => page.waitFor(`!document.querySelector('.cl-caption').hidden
        && document.querySelector('.cl-caption').textContent.includes('[The line rings.]')`,
      { timeout: 15_000, what: 'the ring caption' }),
    });
    assert.equal(await page.text('#call-title'), 'Who is this? Only the chosen one can call the past.');
    await expectButtons(page, 'dialog[open] .ex-btn', ['I am the chosen one!', 'Sorry, wrong number.']);
  });

  await step('S05: Sorry, wrong number. disconnects; Try calling again returns to an empty dial', async () => {
    await page.clickUntil({ name: 'Sorry, wrong number.' }, `window.__call.experience.state.name === 'WRONG_NUMBER'`);
    await page.waitFor(`document.querySelector(${JSON.stringify(PRIMARY)})?.textContent === 'Try calling again'`,
      { timeout: 15_000, what: 'Try calling again' });
    await page.clickUntil(PRIMARY, `window.__call.experience.state.name === 'PHONE_READY'`);
    await waitDial(page);
    assert.equal((await readDial(page)).digits, '');
  });

  await step('S05: redial 1985; I am the chosen one! moves on into the tunnel by itself, Skip focused', async () => {
    await callYear(page, '1985');
    await chooseAndTravel(page, { wait: true });
    await page.waitFor(`document.activeElement?.classList.contains('tn-skip')`, { what: 'focus on Skip Travel' });
  });

  await step('S06: full motion starts the WebGL vortex; Skip Travel lands on the 1985 board', async () => {
    assert.match(await tunnelView(page), /^vortex/);
    await skipTravel(page, 1985);
    assert.equal((await page.focused()).id, 'board-title');
  });
}
