// Browser click-through tests: headless Chrome drives the real
// game page, served from a fresh build of the site with its deployed CSP.
//
//   npm run test:browser
//   SKIP_BROWSER_TESTS=1 npm run test:browser   # skip when memory is tight
//   npm run test:browser -- --only shared        # suites whose name matches
//   npm run test:browser -- --data-checks        # the year-data checks instead
//   npm run test:browser -- --data-checks --only heap
//   npm run test:browser -- --only a11y          # the accessibility audit instead
//   npm run test:browser:hosts                   # Spotify, TMDB, MusicBrainz blocked
//
// One Chrome at a time on this machine: the run holds /tmp/dial-a-year-shots.lock
// (tools/shots-lock.mjs) and waits up to 30 min while another job has it.
// Suites live in tests/browser/*.browser.mjs, outside `npm test`.
import { test } from 'node:test';
import { acquireLock } from './shots-lock.mjs';
import { serveSite } from './browser/server.mjs';
import { launchChrome } from './browser/chrome.mjs';
import { createPage } from './browser/page.mjs';
import mainPath from '../tests/browser/main-path.browser.mjs';
import sharedLinks from '../tests/browser/shared-links.browser.mjs';
import yearData from '../tests/browser/year-data.browser.mjs';
import fallback from '../tests/browser/fallback.browser.mjs';
import contextLoss from '../tests/browser/context-loss.browser.mjs';
import roomItems from '../tests/browser/room-items.browser.mjs';
import lampDark from '../tests/browser/lamp-dark.browser.mjs';
import topicPhotos from '../tests/browser/topic-photos.browser.mjs';
import pinPictures from '../tests/browser/pin-pictures.browser.mjs';
import cinemaPoster from '../tests/browser/cinema-poster.browser.mjs';
import pinMorph from '../tests/browser/pin-morph.browser.mjs';
import hostsBlocked from '../tests/browser/hosts-blocked.browser.mjs';
import a11y from '../tests/browser/a11y.browser.mjs';

const SUITES = [mainPath, sharedLinks, fallback, contextLoss, roomItems, lampDark, topicPhotos, pinPictures, cinemaPoster, pinMorph];
// Opt-in (slow: Slow 3G, traces, heap): npm run test:browser -- --data-checks
const DATA_SUITES = yearData;
// Opt-in (slow; the accessibility audit): npm run test:browser -- --only a11y
const A11Y_SUITES = a11y;

// Opt-in: npm run test:browser:hosts
const HOST_SUITES = [hostsBlocked];

function selected(argv) {
  if (argv.includes('--hosts-blocked')) return HOST_SUITES;
  const at = argv.indexOf('--only');
  const pattern = at === -1 ? null : argv[at + 1];
  if (argv.includes('--data-checks')) return pattern ? DATA_SUITES.filter((s) => s.name.includes(pattern)) : DATA_SUITES;
  if (pattern?.startsWith('a11y')) return A11Y_SUITES.filter((s) => s.name.startsWith(pattern));
  return pattern ? SUITES.filter((s) => s.name.includes(pattern)) : SUITES;
}

if (process.env.SKIP_BROWSER_TESTS) {
  test('browser tests', { skip: 'SKIP_BROWSER_TESTS is set' }, () => {});
} else {
  test('browser tests', async (t) => {
    const release = await acquireLock({
      purpose: 'browser-tests',
      timeoutMs: 30 * 60_000,
      log: (line) => {
        process.stderr.write(`${line}\n`);
        t.diagnostic(line);
      },
    });
    let site;
    let chrome;
    try {
      site = await serveSite();
      chrome = await launchChrome();
      const page = createPage(chrome.session, site.origin);
      for (const suite of selected(process.argv)) await t.test(suite.name, (st) => suite.run(st, page, site));
    } finally {
      chrome?.session.close();
      await chrome?.stop();
      await site?.close();
      release();
    }
  });
}
