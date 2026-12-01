// The render budget run: headless Chrome measures the room per quality
// tier at rest, with each haunt held at its peak, at a lightning peak, at
// the end of lights-out, and in the S07 board, and writes the numbers as
// JSON.
//
//   node tools/perf-report.mjs [out.json] [--tier high|mid|low] [--viewport 1440x900]
//
// --viewport replaces the tier's window size and keeps its pixel ratio, to
// check that a big window stays inside the render-target budget.
//
// Takes the shared browser lock, waits
// while free swap is under 1 GB, and retries a timed-out tier up to 3 times,
// 3 minutes apart. Frame times are software GL (SwiftShader): not a device
// measure.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { acquireLock } from './shots-lock.mjs';
import { serveSite } from './browser/server.mjs';
import { launchChrome } from './browser/chrome.mjs';
import { createPage } from './browser/page.mjs';
import { createPerfSession } from './perf/session.mjs';
import { ROOM_STATES, VIEWPORTS } from './perf/states.mjs';

const GAME = '/app/main/';
const MIN_FREE_SWAP_MB = 1024;
const RETRIES = 3;
const RETRY_WAIT_MS = 3 * 60_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (line) => process.stderr.write(`${line}\n`);

function freeSwapMB() {
  const out = execFileSync('sysctl', ['vm.swapusage'], { encoding: 'utf8' });
  const free = /free = ([\d.]+)M/.exec(out);
  return free ? Number(free[1]) : Infinity;
}

async function waitForSwap() {
  for (let mb = freeSwapMB(); mb < MIN_FREE_SWAP_MB; mb = freeSwapMB()) {
    log(`free swap ${mb} MB < ${MIN_FREE_SWAP_MB} MB, waiting a minute`);
    await sleep(60_000);
  }
}

// One tier: the room states on one load, then the S07 board on another.
async function measureTier(page, perf, tier, size) {
  const viewport = { ...VIEWPORTS[tier], ...size };
  // ?haunt keeps the haunt scheduler off and skips S01–S02; ?reactions
  // opens __previewReaction for lights-out (and never saves settings).
  const any = 'handprint';
  await perf.open(`${GAME}?quality=${tier}&perf&reactions&haunt=${any}`, viewport,
    'window.__gpu && window.__previewHaunt && window.__lightning && window.__previewReaction');
  const states = {};
  states['shadow redraw (load)'] = await perf.evaluate('window.__gpuShadowFrame');
  for (const { name, enter } of ROOM_STATES) {
    log(`  ${tier}: ${name}`);
    states[name] = await perf.measure(enter);
  }

  log(`  ${tier}: S07 board`);
  await perf.open(`${GAME}?quality=${tier}&perf&year=1985`, viewport, 'window.__call?.experience && window.__gpu');
  await page.waitState('SHARED_ENTRY');
  await page.press('Enter');
  await page.waitState('TIME_TUNNEL', { timeout: 120_000 });
  await page.click('.tn-skip', { timeout: 120_000 });
  await page.waitState('YEAR_BOARD', { timeout: 120_000 });
  const before = await perf.evaluate('window.__gpu');
  await sleep(5000);
  const after = await perf.evaluate('window.__gpu');
  states['S07 board'] = {
    ...after,
    roomFramesIn5s: after.frame - before.frame,
    canvases: await perf.evaluate(`document.querySelectorAll('canvas').length`),
    heapMB: await perf.heapMB(),
  };
  return { viewport, states };
}

async function withRetries(what, run) {
  for (let attempt = 1; ; attempt++) {
    try {
      await waitForSwap();
      return await run();
    } catch (error) {
      if (attempt >= RETRIES || !/timed out|Timed out/.test(error.message)) throw error;
      log(`${what}: ${error.message}; retry ${attempt + 1}/${RETRIES} in 3 min`);
      await sleep(RETRY_WAIT_MS);
    }
  }
}

async function main(argv) {
  const out = argv.find((a) => a.endsWith('.json')) ?? 'perf-report.json';
  const only = argv.includes('--tier') ? argv[argv.indexOf('--tier') + 1] : null;
  const [width, height] = argv.includes('--viewport') ? argv[argv.indexOf('--viewport') + 1].split('x').map(Number) : [];
  const size = width && height ? { width, height } : {};
  const tiers = Object.keys(VIEWPORTS).filter((t) => !only || t === only);
  const report = { date: new Date().toISOString(), tiers: {} };
  for (const tier of tiers) {
    report.tiers[tier] = await withRetries(tier, async () => {
      const release = await acquireLock({ purpose: `perf-report ${tier}`, timeoutMs: 30 * 60_000, log });
      let site;
      let chrome;
      try {
        site = await serveSite();
        chrome = await launchChrome();
        const page = createPage(chrome.session, site.origin);
        const result = await measureTier(page, createPerfSession(page, site.origin), tier, size);
        result.problems = [...chrome.session.problems];
        return result;
      } finally {
        chrome?.session.close();
        await chrome?.stop();
        await site?.close();
        release();
      }
    });
    writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
  }
  log(`wrote ${out}`);
}

await main(process.argv.slice(2));
