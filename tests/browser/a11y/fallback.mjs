// The 2D fallback (?nowebgl): its title card, the typed-year panel,
// the board it reaches, and a shared link's invitation.
import { createChain } from '../chain.mjs';
import { inspect, verdicts } from './inspect.mjs';
import { createReport } from './report.mjs';

const READY = 'window.__fallback';
const stateIs = (name) => `window.__fallback.experience.state.name === ${JSON.stringify(name)}`;

export default {
  name: 'a11y fallback',
  async run(t, page) {
    const step = createChain(t, page);
    const report = createReport('fallback');
    await step('?nowebgl opens on the title card', async () => {
      await page.open('/?nowebgl', { ready: READY });
      await page.waitFor(`document.activeElement?.className === 'en-enter'`, { what: 'focus on Enter the Room' });
    });
    await inspect(step, page, report, 'Fallback S01 title card', { shots: 'fallback-title' });

    await step('Continue Muted opens the year panel', async () => {
      await page.click('.en-muted');
      await page.waitFor(`document.activeElement?.id === 'fb-year'`, { what: 'focus in the year field' });
    });
    await inspect(step, page, report, 'Fallback S03 year panel', { shots: 'fallback-dial' });

    await step('a typed 1985 reaches the board', async () => {
      await page.type('1985');
      await page.press('Enter');
      await page.waitFor(`${stateIs('YEAR_BOARD')} && document.querySelector('button.open') && !document.querySelector('[data-state="loading"]')`,
        { timeout: 30_000, what: 'the 1985 board' });
    });
    await inspect(step, page, report, 'Fallback S07 board', { shots: 'fallback-board' });

    await step('a shared /?nowebgl&year=1985 link opens the invitation', async () => {
      await page.open('/?nowebgl&year=1985', { ready: READY });
      await page.waitFor(`${stateIs('SHARED_ENTRY')} && document.querySelector('dialog[open]')`, { what: 'the invitation' });
    });
    await inspect(step, page, report, 'Fallback S08 shared invitation', { shots: 'fallback-invitation' });

    await verdicts(step, report);
  },
};
