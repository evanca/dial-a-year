// S03 validation with number keys and the typed field:
// too few digits, before 1940, the current year, the future, and
// both ends of the range; S04's two ways back; a digit dialled by pointer.
import assert from 'node:assert/strict';
import {
  SECONDARY, dialKeys, dialTyped, expectFocus, expectRejected, focusInDial, openWarning, readDial, waitDial,
} from '../game.mjs';
import { dragDigit } from '../dial-drag.mjs';
import { VOICE_POOLS, VOICE_TEXT } from '../../../src/audio/voice-cues.js';

// Each rejection plays one take from its slot's pool, and the line
// shown is that take's caption, so any take's text passes.
const takes = (slot) => {
  const lines = (VOICE_POOLS[slot] ?? []).map((id) => VOICE_TEXT[id]);
  assert.ok(lines.length && lines.every(Boolean), `${slot} has takes with captions`);
  return lines;
};
const LINES = {
  digits: takes('OP_DIGITS_01'),
  old: takes('OP_OLD_01'),
  current: takes('OP_CURRENT_01'),
  future: takes('OP_FUTURE_01'),
};

export default async function dial(step, page) {
  await step('S03: three digits and Enter reject with the four-digits line, digits kept', async () => {
    await dialKeys(page, '193');
    await page.press('Enter');
    await expectRejected(page, LINES.digits);
    assert.equal((await readDial(page)).digits, '193');
  });

  await step('S03: the fourth digit makes 1939, rejected as before 1940, then cleared', async () => {
    await page.press('9');
    await expectRejected(page, LINES.old);
    await page.waitFor(`[...document.querySelectorAll('#year-buffer span')].every((s) => !s.textContent)`, { what: 'the buffer to clear' });
  });

  // On the dial itself: 2026 is the current year, 2050 the future.
  for (const [year, line] of [['2026', LINES.current], ['2050', LINES.future]]) {
    await step(`S03: dialled ${year} rejects with its own line, then clears`, async () => {
      await dialKeys(page, year);
      await expectRejected(page, line);
      await page.waitFor(`[...document.querySelectorAll('#year-buffer span')].every((s) => !s.textContent)`, { what: 'the buffer to clear' });
    });
  }

  for (const [year, line] of [['2026', LINES.current], ['2050', LINES.future], ['1200', LINES.old]]) {
    await step(`S03: typed ${year} rejects with its own line`, async () => {
      await dialTyped(page, year);
      await expectRejected(page, line);
    });
  }

  await step('S03: Escape closes the typed field and keeps the dial view', async () => {
    await page.press('Escape');
    assert.equal(await page.evaluate(`document.getElementById('type-form').hidden`), true);
    assert.equal((await page.focused()).id, 'type-toggle');
    assert.equal(await page.state(), 'PHONE_READY');
  });

  await step("S04: 1940 is accepted; No, I'm scared. returns to the dial with the year on show", async () => {
    await openWarning(page, '1940');
    await page.clickUntil(SECONDARY, `window.__call.experience.state.name === 'PHONE_READY'`);
    await waitDial(page);
    assert.equal((await readDial(page)).digits, '1940');
    await expectFocus(page, focusInDial, 'the dial');
  });

  await step('S04: 2025 is accepted; Escape cancels back to the dial', async () => {
    await openWarning(page, '2025');
    await page.waitFor(`document.activeElement.textContent.trim() === 'Call the Number'`, { what: 'focus on Call the Number' });
    await page.pressUntil('Escape', `window.__call.experience.state.name === 'PHONE_READY'`);
    await waitDial(page);
    await expectFocus(page, focusInDial, 'the dial');
  });

  await step('S03: dragging the 1 hole to the finger stop with a pointer dials 1', async () => {
    await page.click('#dial-clear');
    await page.waitFor(`[...document.querySelectorAll('#year-buffer span')].every((s) => !s.textContent)`, { what: 'the buffer to clear' });
    await dragDigit(page, '1');
    await page.waitFor(`[...document.querySelectorAll('#year-buffer span')].map((s) => s.textContent).join('') === '1'
      && window.__call.experience.state.name === 'PHONE_READY'`, { what: 'the buffer to read 1, the wheel back at rest' });
  });
}
