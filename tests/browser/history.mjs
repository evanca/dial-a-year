// The browser's own controls: the Back button and Reload, through the
// DevTools protocol rather than the page's history API, as a player would.

// The 3D room holds the main thread for minutes on load in software WebGL.
const RELOAD_TIMEOUT_MS = 420_000;

export async function goBack(page) {
  const { currentIndex, entries } = await page.send('Page.getNavigationHistory');
  if (currentIndex < 1) throw new Error('no history entry to go back to');
  await page.send('Page.navigateToHistoryEntry', { entryId: entries[currentIndex - 1].id });
}

// Reloads the page and waits for the new one, with the lightning held dark
// again (game.mjs openGame). The old page is marked, so its experience
// never passes for the new one's.
export async function reloadGame(page) {
  await page.evaluate(`(window.__beforeReload = true)`);
  page.problems.length = 0;
  await page.send('Page.reload', { ignoreCache: false });
  const end = Date.now() + RELOAD_TIMEOUT_MS;
  for (;;) {
    // Evaluating while the page swaps can fail: try again until it is up.
    const ready = await page.evaluate(`!window.__beforeReload && Boolean(window.__call?.experience && window.__lightning)`)
      .catch(() => false);
    if (ready) break;
    if (Date.now() > end) throw new Error('Timed out waiting for the reloaded page');
    await page.sleep(200);
  }
  await page.evaluate(`(window.__lightning.preview(0), true)`);
}
