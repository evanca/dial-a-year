// Real browser screenshots for design review, with no npm install.
// Launches headless Chrome, drives it over the DevTools protocol, saves PNGs.
//
//   node tools/screenshot.mjs <url> [--out dir] [--sizes desktop,phone]
//        [--reduced-motion both|on|off] [--wait ms] [--steps file.mjs]
//
// Sizes: desktop 1440×900, laptop 1280×800, tablet 820×1180 (touch),
// phone 390×844 (touch), small-phone 360×740 (touch). Each shot is named
// <size>[-reduced].png and starts from a fresh browser profile state, so
// first-visit UI shows in every shot.
// --steps runs `export default async ({ send, sleep, evaluate }) => result`
// after the page loads (drag the dial, press keys, open a dialog) and before
// the shot; its result is printed as JSON.
//
// Exits non-zero if the page fails to load (HTTP error, refused connection).
// Console errors, uncaught exceptions and failed resource loads are listed;
// `console: clean` means there were none.
//
// Chrome: CHROME_BIN, else the standard macOS / Linux install paths.
// WebGL uses SwiftShader (software), so 3D pages need --wait 15000 or more.
//
// One Chrome at a time on this machine: the run takes the shared lock
// /tmp/dial-a-year-shots.lock (tools/shots-lock.mjs) before Chrome starts and
// waits up to 30 min while another job holds it. Under `shots-lock run` or
// a shell that ran `shots-lock acquire --pid $$`, it uses that hold.
import { spawn } from 'node:child_process';
import { acquireLock } from './shots-lock.mjs';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const SIZES = {
  desktop: { width: 1440, height: 900, touch: false },
  laptop: { width: 1280, height: 800, touch: false },
  tablet: { width: 820, height: 1180, touch: true },
  phone: { width: 390, height: 844, touch: true },
  'small-phone': { width: 360, height: 740, touch: true },
};
const MOTION_MODES = { off: [false], on: [true], both: [false, true] };
const CALL_TIMEOUT_MS = 60_000;

const CHROME_PATHS = [
  process.env.CHROME_BIN,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];

const USAGE = 'Usage: node tools/screenshot.mjs <url> [--out dir] [--sizes desktop,phone] '
  + '[--reduced-motion both|on|off] [--wait ms] [--steps file.mjs]';

function parseArgs(argv) {
  const options = { out: 'screenshots', sizes: ['desktop', 'phone'], reducedMotion: 'off', wait: 4000, steps: null };
  const [url, ...rest] = argv;
  if (!url || url.startsWith('--')) throw new Error(USAGE);
  for (let i = 0; i < rest.length; i += 2) {
    const [key, value] = [rest[i], rest[i + 1]];
    if (value === undefined) throw new Error(`${key} needs a value\n${USAGE}`);
    if (key === '--out') options.out = value;
    else if (key === '--sizes') options.sizes = value.split(',');
    else if (key === '--reduced-motion') options.reducedMotion = value;
    else if (key === '--wait') options.wait = Number(value);
    else if (key === '--steps') options.steps = resolve(value);
    else throw new Error(`Unknown option ${key}\n${USAGE}`);
  }
  for (const size of options.sizes) if (!SIZES[size]) throw new Error(`Unknown size "${size}"`);
  if (!MOTION_MODES[options.reducedMotion]) throw new Error('--reduced-motion must be both, on or off');
  if (!(options.wait >= 0)) throw new Error('--wait must be a number of milliseconds');
  return { url, ...options };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launch() {
  const bin = CHROME_PATHS.find((p) => p && existsSync(p));
  if (!bin) throw new Error('Chrome not found; set CHROME_BIN');
  const profile = mkdtempSync(join(tmpdir(), 'dial-shot-'));
  // Port 0: Chrome picks a free port and writes it to DevToolsActivePort,
  // so we never attach to some other browser.
  const chrome = spawn(bin, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
    '--no-sandbox', '--disable-gpu', '--disable-crash-reporter', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', 'about:blank',
  ], { stdio: 'ignore' });
  const exited = new Promise((r) => (chrome.exitCode !== null ? r() : chrome.once('exit', r)));
  async function stop() {
    if (chrome.exitCode === null && chrome.signalCode === null) chrome.kill('SIGKILL');
    await exited;
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  for (let i = 0; i < 150; i++) {
    await sleep(200);
    if (chrome.exitCode !== null) break;
    try {
      const port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
      const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = targets.find((t) => t.type === 'page');
      if (page) return { page, stop };
    } catch {}
  }
  await stop();
  throw new Error('Chrome did not start');
}

async function connect(page) {
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => {
    ws.addEventListener('open', r);
    ws.addEventListener('error', () => j(new Error('Could not connect to Chrome')));
  });
  let id = 0;
  let closed = null;
  const pending = new Map();
  const problems = [];
  ws.addEventListener('close', () => {
    closed = new Error('Chrome closed the connection');
    for (const { reject } of pending.values()) reject(closed);
    pending.clear();
  });
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      const call = pending.get(m.id);
      pending.delete(m.id);
      clearTimeout(call.timer);
      if (m.error) call.reject(new Error(`${call.method}: ${m.error.message}`));
      else call.resolve(m.result);
    }
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) {
      problems.push(`${m.params.type}: ${m.params.args.map((a) => a.value ?? a.description).join(' ')}`);
    }
    if (m.method === 'Runtime.exceptionThrown') {
      problems.push(`exception: ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`);
    }
    // Failed resource loads (missing module, texture, font) arrive here.
    // Not the page's problem: the browser's favicon probe, and performance
    // notes from the software GPU (SwiftShader) used in headless runs.
    if (m.method === 'Log.entryAdded' && ['error', 'warning'].includes(m.params.entry.level)
      && !m.params.entry.url?.endsWith('/favicon.ico')
      && !/GPU stall due to ReadPixels|GL Driver Message \(OpenGL, Performance/.test(m.params.entry.text)) {
      const { level, text, url } = m.params.entry;
      problems.push(`${level}: ${text}${url ? ` (${url})` : ''}`);
    }
  });
  const send = (method, params = {}) => new Promise((resolveCall, reject) => {
    if (closed) return reject(closed);
    const callId = ++id;
    const timer = setTimeout(() => {
      pending.delete(callId);
      reject(new Error(`${method} timed out`));
    }, CALL_TIMEOUT_MS);
    pending.set(callId, { resolve: resolveCall, reject, timer, method });
    ws.send(JSON.stringify({ id: callId, method, params }));
  });
  const evaluate = async (expression) =>
    (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
  return { ws, send, evaluate, problems };
}

async function load(send, evaluate, url) {
  const { errorText } = await send('Page.navigate', { url });
  if (errorText) throw new Error(`Could not load ${url}: ${errorText}`);
  await sleep(300);
  const status = await evaluate(`performance.getEntriesByType('navigation')[0]?.responseStatus ?? 0`);
  if (status >= 400) throw new Error(`Could not load ${url}: HTTP ${status}`);
}

async function shoot({ url, out, sizes, reducedMotion, wait, steps }) {
  mkdirSync(out, { recursive: true });
  const runSteps = steps ? (await import(pathToFileURL(steps))).default : null;
  const release = await acquireLock({
    purpose: `screenshot ${url}`.slice(0, 120),
    timeoutMs: 30 * 60_000,
    log: (line) => process.stderr.write(`${line}\n`),
  });
  try {
    await shootLocked({ url, out, sizes, reducedMotion, wait, runSteps });
  } finally {
    release();
  }
}

async function shootLocked({ url, out, sizes, reducedMotion, wait, runSteps }) {
  const { page, stop } = await launch();
  let ws;
  try {
    const session = await connect(page);
    ws = session.ws;
    const { send, evaluate, problems } = session;
    await send('Runtime.enable');
    await send('Log.enable');
    await send('Page.enable');
    for (const name of sizes) {
      const { width, height, touch } = SIZES[name];
      for (const reduced of MOTION_MODES[reducedMotion]) {
        // Fresh state per shot: no storage or cache carried over.
        await send('Page.navigate', { url: 'about:blank' });
        await send('Storage.clearDataForOrigin', { origin: new URL(url).origin, storageTypes: 'all' });
        await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: touch });
        await send('Emulation.setTouchEmulationEnabled', touch ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
        await send('Emulation.setEmulatedMedia', {
          features: [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }],
        });
        await load(send, evaluate, url);
        await sleep(wait);
        const label = `${name}${reduced ? '-reduced' : ''}`;
        if (runSteps) process.stdout.write(`${label} steps: ${JSON.stringify(await runSteps({ send, sleep, evaluate }))}\n`);
        const shot = await send('Page.captureScreenshot', { format: 'png' });
        const file = join(out, `${label}.png`);
        writeFileSync(file, Buffer.from(shot.data, 'base64'));
        process.stdout.write(`${file}\n`);
      }
    }
    process.stdout.write(problems.length ? `console:\n${problems.join('\n')}\n` : 'console: clean\n');
  } finally {
    ws?.close();
    await stop();
  }
}

Promise.resolve()
  .then(() => shoot(parseArgs(process.argv.slice(2))))
  .catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  });
