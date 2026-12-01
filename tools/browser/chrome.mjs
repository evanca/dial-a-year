// Headless Chrome over the DevTools protocol, with no npm install: the same
// launch as tools/screenshot.mjs (software WebGL through SwiftShader, a
// throwaway profile, a port Chrome picks itself). `problems` collects every
// console error and warning, uncaught exception and failed resource load.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Long: SwiftShader can hold the page's main thread for two minutes on load.
const CALL_TIMEOUT_MS = 240_000;
const CHROME_PATHS = [
  process.env.CHROME_BIN,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];

// Not the page's problem: the favicon probe, the software GPU's performance
// notes, and the web fonts the tests block on purpose (see page.mjs).
const IGNORED = [
  /GPU stall due to ReadPixels/,
  /GL Driver Message \(OpenGL, Performance/,
  // Three.js notes that software WebGL (SwiftShader) lacks this extension.
  /KHR_parallel_shader_compile extension not supported/,
  /fonts\.(googleapis|gstatic)\.com/,
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launchChrome() {
  const bin = CHROME_PATHS.find((p) => p && existsSync(p));
  if (!bin) throw new Error('Chrome not found; set CHROME_BIN');
  const profile = mkdtempSync(join(tmpdir(), 'dial-browser-'));
  const chrome = spawn(bin, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
    '--no-sandbox', '--disable-gpu', '--disable-crash-reporter', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', 'about:blank',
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
      if (page) return { session: await connect(page), stop };
    } catch {}
  }
  await stop();
  throw new Error('Chrome did not start');
}

function problemFrom(m) {
  if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) {
    return `${m.params.type}: ${m.params.args.map((a) => a.value ?? a.description).join(' ')}`;
  }
  if (m.method === 'Runtime.exceptionThrown') {
    return `exception: ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`;
  }
  if (m.method === 'Log.entryAdded' && ['error', 'warning'].includes(m.params.entry.level)
    && !m.params.entry.url?.endsWith('/favicon.ico')) {
    const { level, text, url } = m.params.entry;
    return `${level}: ${text}${url ? ` (${url})` : ''}`;
  }
  return null;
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
  const listeners = new Map(); // method → Set of fn(params, sessionId)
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
      return;
    }
    listeners.get(m.method)?.forEach((fn) => fn(m.params, m.sessionId));
    if (m.sessionId) return; // a worker's own console is not the page's
    const problem = problemFrom(m);
    if (problem && !IGNORED.some((re) => re.test(problem))) problems.push(problem);
  });
  // `sessionId` sends to an attached target (a worker) instead of the page.
  const send = (method, params = {}, sessionId) => new Promise((resolveCall, reject) => {
    if (closed) return reject(closed);
    const callId = ++id;
    const timer = setTimeout(() => {
      pending.delete(callId);
      reject(new Error(`${method} timed out`));
    }, CALL_TIMEOUT_MS);
    pending.set(callId, { resolve: resolveCall, reject, timer, method });
    ws.send(JSON.stringify({ id: callId, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  // Protocol events: on('Network.requestWillBeSent', fn) → off().
  function on(method, fn) {
    if (!listeners.has(method)) listeners.set(method, new Set());
    listeners.get(method).add(fn);
    return () => listeners.get(method).delete(fn);
  }
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  await send('Network.enable');
  return { send, on, problems, close: () => ws.close() };
}
