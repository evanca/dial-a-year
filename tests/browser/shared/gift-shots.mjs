// The five review screenshots for the gift flow (Task 18.1), saved as
// JPEGs in screenshots/gift/ (git-ignored) or the folder in GIFT_SHOTS_OUT:
//   day-card-320x568.jpg, day-card-390x844.jpg, day-card-768x1024.jpg,
//   day-card-1280x800.jpg   a Recipient_Board with a Day_Card, exact match shown
//   gift-flow-390.jpg       the Gift_Flow with a valid date and the link shown
// Called from the shared-links suite, which has the board open.
import assert from 'node:assert/strict';
import { mkdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { saveJpeg } from '../a11y/shots.mjs';
import { BOARD_SIZES, DAY_CARD, typeBirthDate } from './birthday.mjs';

export const OUT = resolve(process.env.GIFT_SHOTS_OUT ?? new URL('../../../screenshots/gift', import.meta.url).pathname);
export const FILES = [...BOARD_SIZES.map(([w, h]) => `day-card-${w}x${h}.jpg`), 'gift-flow-390.jpg'];

// A JPEG of a blank page is a few KB; a board or dialog is far more.
const MIN_BYTES = 15_000;

function checked(file) {
  assert.ok(statSync(file).size > MIN_BYTES, `${file} is too small: a blank shot?`);
  return file;
}


export default async function giftShots(step, page, pick) {
  mkdirSync(OUT, { recursive: true });

  await step('screenshots: the Day_Card board at 320x568, 390x844, 768x1024 and 1280x800', async () => {
    try {
      for (const [width, height] of BOARD_SIZES) {
        await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
        await page.sleep(1200);
        await page.waitFor(`document.querySelector('${DAY_CARD}')?.checkVisibility()`, { what: `the Day_Card at ${width}x${height}` });
        assert.equal(await page.evaluate(`document.querySelectorAll('${DAY_CARD} .day-card__exact').length`), 1, 'the exact match is shown');
        checked(await saveJpeg(page, resolve(OUT, `day-card-${width}x${height}.jpg`)));
      }
    } finally {
      await page.send('Emulation.setDeviceMetricsOverride', { width: 800, height: 560, deviceScaleFactor: 1, mobile: false });
      await page.sleep(600);
    }
  });

  await step('screenshots: the Gift_Flow at 390 wide with a valid date and the link shown', async () => {
    await page.open('/?nowebgl', { ready: 'window.__fallback', reduced: true, width: 390, height: 844 });
    await page.clickUntil('.en-gift', `document.querySelector('dialog.share-dialog--gift[open]')`);
    await page.waitFor(`document.activeElement?.id === 'gift-flow-date'`, { what: 'focus in the date field' });
    await typeBirthDate(page, pick.birthDate);
    await page.waitFor(`document.querySelector('dialog[open] .sd-link')?.value.includes('born=${pick.birthDate}')`, { what: 'the link' });
    await page.sleep(900);
    checked(await saveJpeg(page, resolve(OUT, 'gift-flow-390.jpg')));
    await page.send('Emulation.setDeviceMetricsOverride', { width: 800, height: 560, deviceScaleFactor: 1, mobile: false });
  });

  await step('screenshots: five files written', () => {
    for (const f of FILES) checked(resolve(OUT, f));
    process.stderr.write(`gift screenshots written to ${OUT}\n`);
    console.log(`gift screenshots written to ${OUT}`);
  });
}
