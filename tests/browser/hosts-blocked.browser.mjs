// The third-party hosts the game shows content from (Spotify, TMDB,
// MusicBrainz) are blocked as DevTools' request blocking does. The board
// must still open, the music and movie cards must open without any error
// wording, the block must have taken effect (blocked Spotify and TMDB image
// requests and the Spotify player frame are counted), and the console must
// show no error. Chrome reports a request stopped by Network.setBlockedURLs
// (reason "inspector") as a Network.loadingFailed event only: 0 Log.entryAdded
// lines in a run on 25 Nov 2026 with 40 blocked requests. A "Failed to load
// resource" line for a blocked host is still tolerated, in case another Chrome
// logs it. Opt-in (one real Chrome, software WebGL), not part of the default run:
//
//   npm run test:browser:hosts
import assert from 'node:assert/strict';
import { openReview, pinsFilled, settled } from './data/review.mjs';

const YEAR = 1985;
const HOSTS = [
  'open.spotify.com', 'spotify.com', 'scdn.co',
  'api.themoviedb.org', 'image.tmdb.org',
  'musicbrainz.org', 'coverartarchive.org',
];
const BLOCK = HOSTS.map((h) => `*${h}*`);
const PANEL = 'dialog.artifact-panel[open]';
const CARDS = [['music', 'The Sound of 1985'], ['movies', 'At the Cinema']];
// Wording a player must never read on a card (no gap text).
const ERROR_TEXT = /\b(error|unavailable|not available|couldn['’]t|could not|something went wrong|undefined|NaN)\b|\bnull\b|\bfailed\b/i;
// Chrome's own line for a request the block stopped; any other line is a problem.
const blockedLine = (p) => /^(error|warning): Failed to load resource: net::ERR_BLOCKED_BY_CLIENT/.test(p)
  && HOSTS.some((h) => p.includes(h));
const wording = (page, selector) => page.evaluate(`(() => {
  const root = document.querySelector(${JSON.stringify(selector)});
  const out = [];
  for (const n of root.querySelectorAll('*')) {
    if (n.closest('iframe, script, style, [hidden]')) continue;
    for (const c of n.childNodes) if (c.nodeType === 3 && c.textContent.trim()) out.push(c.textContent.trim());
    for (const a of ['aria-label', 'alt', 'title']) if (n.getAttribute(a)) out.push(n.getAttribute(a));
  }
  return out;
})()`);

export default {
  name: 'hosts blocked: Spotify, TMDB, MusicBrainz',
  async run(t, page) {
    await t.test(`${YEAR} board opens and its cards read cleanly with the hosts blocked`, async () => {
      const urls = new Map();
      const blocked = [];
      const frames = [];
      const failures = [];
      const offSent = page.on('Network.requestWillBeSent', (p) => urls.set(p.requestId, p.request.url));
      const off = page.on('Network.loadingFailed', (p) => {
        const url = p.blockedReason && urls.get(p.requestId);
        if (url) blocked.push(url);
      });
      // Network.setBlockedURLs does not stop the player's frame (a cross-origin document in its own process), so documents from the hosts are failed through Fetch.
      const offFrame = page.on('Fetch.requestPaused', ({ requestId, request, resourceType }) => {
        if (resourceType === 'Document') frames.push(request.url);
        page.send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' })
          .catch((e) => failures.push(`Fetch.failRequest ${request.url}: ${e.message}`));
      });
      let remove;
      try {
        await page.send('Fetch.enable', { patterns: HOSTS.map((h) => ({ urlPattern: `*${h}*`, resourceType: 'Document' })) });
        remove = await openReview(page, YEAR, { block: BLOCK });
        await settled(page, YEAR);
        await pinsFilled(page);
        assert.equal(await page.evaluate(`window.__experience.state.name`), 'YEAR_BOARD', 'the board opened');
        assert.deepEqual(await wording(page, 'main, body').then((w) => w.filter((s) => ERROR_TEXT.test(s))), [], 'the board shows no error wording');

        for (const [topic, name] of CARDS) {
          await page.clickUntil({ name }, `window.__experience.state.name === 'ARTIFACT_OPEN'`);
          await page.waitFor(`document.querySelector(${JSON.stringify(PANEL)}) && !document.querySelector('${PANEL} [aria-busy="true"]')`, { what: `${topic} panel` });
          assert.deepEqual((await wording(page, PANEL)).filter((s) => ERROR_TEXT.test(s)), [], `${topic} card shows no error wording`);
          await page.press('Escape');
          await page.waitFor(`window.__experience.state.name === 'YEAR_BOARD'`, { what: 'the board again' });
        }
      } finally {
        off();
        offFrame();
        offSent();
        // A failing cleanup must not hide the assertion that failed.
        await page.send('Fetch.disable').catch((e) => failures.push(`Fetch.disable: ${e.message}`));
        await remove?.().catch((e) => failures.push(`recorder removal: ${e.message}`));
      }
      const onHost = (url, host) => { const h = new URL(url).hostname; return h === host || h.endsWith(`.${host}`); };
      const count = (host) => blocked.filter((u) => onHost(u, host)).length;
      t.diagnostic(`blocked requests: ${blocked.length} (scdn.co ${count('scdn.co')}, tmdb.org ${count('tmdb.org')})`);
      assert.ok(count('scdn.co') > 0 && count('image.tmdb.org') > 0, 'the block took effect: Spotify and TMDB images were stopped');
      assert.ok(frames.some((u) => onHost(u, 'open.spotify.com')), 'the Spotify player frame was stopped');
      assert.deepEqual([...failures, ...page.problems.filter((p) => !blockedLine(p))], [], 'no console error or warning, no failed block');
    });
  },
};
