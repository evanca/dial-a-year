// The room items in a real browser: real mouse clicks on three items
// in the 3D room, the cooldown, the keyboard list and the dial taking over.
// The room opens straight at the phone (`&view=room` skips the dare), where
// the idle room lets items react.
import assert from 'node:assert/strict';
import { createChain } from './chain.mjs';
import { openGame } from './game.mjs';
import { itemById } from '../../src/reactions/items/catalog.js';

const CLICKED = ['lamp', 'note', 'candy'];

const said = (text) => `[...document.querySelectorAll('[aria-live]')].some((n) => n.textContent === ${JSON.stringify(text)})`;

async function clickItem(page, id) {
  const point = await page.waitFor(`window.__roomItems?.point(${JSON.stringify(id)})`, { what: `${id} on screen` });
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
    await page.send('Input.dispatchMouseEvent', { type, x: point.x, y: point.y, button: 'left', clickCount: 1 });
  }
  return page.waitFor(`window.__roomItems.last?.id === ${JSON.stringify(id)} && window.__roomItems.last`, { what: `${id} to answer` });
}

export default {
  name: 'room items',
  async run(t, page) {
    const step = createChain(t, page);

    await step('the room opens at the phone with the items on', async () => {
      await openGame(page, '&view=room');
      await page.waitFor(`window.__roomItems && !document.querySelector('.room-items').hidden`, { timeout: 60_000, what: 'the item list' });
    });

    for (const id of CLICKED) {
      await step(`a click on the ${id} plays its reaction and says it once`, async () => {
        const result = await clickItem(page, id);
        assert.deepEqual(result, { played: true, id, calm: false });
        await page.waitFor(said(itemById(id).say), { what: `the ${id} announced` });
        assert.equal(await page.evaluate(`document.getElementById('scene').dataset.view`), 'room', 'the camera stayed in the room');
      });
    }

    await step('a second click within the cooldown does nothing', async () => {
      const result = await clickItem(page, 'candy');
      assert.equal(result.reason, 'cooldown');
    });

    await step('the keyboard list: Tab from the view toggle reaches the items by name, Enter plays one', async () => {
      await page.evaluate(`(document.getElementById('view-toggle').focus(), true)`);
      await page.press('Tab');
      assert.deepEqual(await page.focused(), { tag: 'BUTTON', id: '', name: 'Window' });
      assert.equal(await page.visible('.room-items'), true, 'the list shows while focused');
      await page.press('Enter');
      await page.waitFor(`window.__roomItems.last?.id === 'window' && window.__roomItems.last.played`, { what: 'the window to react' });
      await page.waitFor(said(itemById('window').say), { what: 'the window announced' });
      const names = await page.evaluate(`[...document.querySelectorAll('.room-item')].map((b) => b.textContent)`);
      assert.equal(names.length, 9);
    });

    await step('at the dial the list hides and items are off', async () => {
      await page.click('#view-toggle');
      await page.waitFor(`document.getElementById('scene').dataset.view === 'dial'`, { what: 'the dial view' });
      await page.waitFor(`document.querySelector('.room-items').hidden`, { what: 'the item list to hide' });
      assert.equal(await page.evaluate(`window.__roomItems.activate('ghost').reason`), 'off');
    });
  },
};
