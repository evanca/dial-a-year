// The year data is fetched in a dedicated worker (src/year-data/worker.js),
// and the page's URL blocking does not reach a worker's requests. This
// attaches to every worker as it starts (paused until set up), so blocking
// reaches it too, its Network events come in (with its sessionId), and the
// heap check can read its heap. Network.emulateNetworkConditions is "Not
// supported" on a worker, so throttling is done by the test server
// (tools/browser/throttle.mjs).
export async function controlWorkers(page, { block = [] } = {}) {
  const sessions = [];
  const errors = [];

  async function setUp(id) {
    await page.send('Network.enable', {}, id);
    if (block.length) await page.send('Network.setBlockedURLs', { urls: block }, id);
  }

  const offs = [
    page.on('Target.attachedToTarget', async ({ sessionId, targetInfo }) => {
      try {
        if (targetInfo.type === 'worker') {
          sessions.push(sessionId);
          await setUp(sessionId);
        }
      } catch (error) {
        errors.push(`${targetInfo.url}: ${error.message}`);
      } finally {
        page.send('Runtime.runIfWaitingForDebugger', {}, sessionId).catch(() => {});
      }
    }),
    page.on('Target.detachedFromTarget', ({ sessionId }) => {
      const at = sessions.indexOf(sessionId);
      if (at !== -1) sessions.splice(at, 1);
    }),
  ];
  await page.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });

  return {
    errors,
    get session() {
      return sessions.at(-1) ?? null;
    },
    async stop() {
      offs.forEach((off) => off());
      await page.send('Target.setAutoAttach', { autoAttach: false, waitForDebuggerOnStart: false, flatten: true });
    },
  };
}
