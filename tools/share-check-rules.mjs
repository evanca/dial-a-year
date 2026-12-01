// Share_Check rules: logic for the two Kiro hooks in .kiro/hooks/share-tests.json.
// Every dependency (tmp folder, clock, runner, stderr, spawn) is injected so the
// tests need no real test run.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn as nodeSpawn } from 'node:child_process';

export const SHARE_TEST_GLOBS = ['tests/share/*.test.js']; // same as the test:share script (a test checks this)
export const MAX_BLOCKS = 3; // failed stops that keep the agent working
export const TEST_BUDGET_MS = 25_000; // the runner is killed here; the hook timeout is 30 s
export const STALE_MS = 12 * 60 * 60 * 1000;

const NOTE_DIR = 'dial-a-year-share-check';
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const MATCHER = /(^|[\\/])src[\\/]share[\\/]/;
const OUTPUT_CAP = 200 * 1024;

/** Reads the hook's stdin JSON. Never throws. */
export function parseInput(text) {
  let data;
  try {
    data = JSON.parse(String(text ?? ''));
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const { session_id: sessionId, cwd, file_path: filePath } = data;
  if (typeof sessionId !== 'string' || sessionId === '') return null;
  return {
    sessionId,
    cwd: typeof cwd === 'string' && cwd !== '' ? cwd : undefined,
    filePath: typeof filePath === 'string' && filePath !== '' ? filePath : undefined,
  };
}

function normalizePath(p) {
  let s = p.replace(/\\/g, '/');
  if (/^[A-Za-z]:/.test(s)) s = s[0].toLowerCase() + s.slice(1);
  return path.posix.normalize(s);
}

/** True when the file sits under <cwd>/src/share/. */
export function isShareFile(filePath, cwd) {
  if (typeof filePath !== 'string' || filePath === '') return false;
  if (!cwd) return MATCHER.test(filePath);
  const file = normalizePath(filePath);
  const root = normalizePath(cwd).replace(/\/+$/, '');
  const absolute = file.startsWith('/') || /^[a-z]:\//.test(file);
  let rel;
  if (absolute) {
    if (!file.startsWith(`${root}/`)) return false;
    rel = file.slice(root.length + 1);
  } else {
    rel = file;
  }
  return rel.startsWith('src/share/') && rel.length > 'src/share/'.length;
}

function noteFile(tmpDir, sessionId) {
  const name = SAFE_ID.test(sessionId)
    ? sessionId
    : `h-${crypto.createHash('sha256').update(sessionId).digest('hex').slice(0, 32)}`;
  return path.join(tmpDir, NOTE_DIR, `${name}.json`);
}

function readNote(file) {
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch {
    return { state: 'none' };
  }
  try {
    const n = JSON.parse(raw);
    if (n && typeof n === 'object' && Number.isFinite(n.at) && Number.isInteger(n.blocks) && n.blocks >= 0) {
      return { state: 'ok', note: n };
    }
  } catch {
    /* corrupt, handled below */
  }
  return { state: 'corrupt' };
}

function removeFile(file) {
  try {
    fs.rmSync(file, { force: true });
  } catch {
    /* best effort */
  }
}

function writeNote(file, note) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 }); // private: the note names the session's edited files
  fs.writeFileSync(tmp, JSON.stringify(note));
  fs.renameSync(tmp, file); // a reader never sees half a file
}

function cleanStale(dir, nowMs) {
  let names;
  try {
    names = fs.readdirSync(dir);
  } catch {
    return;
  }
  for (const name of names) {
    if (!name.endsWith('.json')) continue;
    const file = path.join(dir, name);
    const r = readNote(file);
    if (r.state === 'ok' && nowMs - r.note.at > STALE_MS) removeFile(file);
  }
}

/** PostFileSave hook: records that this session edited share code. Always 0. */
export function note(text, { tmpDir, now }) {
  const input = parseInput(text);
  if (!input || !isShareFile(input.filePath, input.cwd)) return 0;
  const at = now();
  const file = noteFile(tmpDir, input.sessionId);
  const old = readNote(file);
  const blocks = old.state === 'ok' ? old.note.blocks : 0; // keep the guard across edits
  writeNote(file, { session: input.sessionId, at, blocks });
  cleanStale(path.dirname(file), at);
  return 0;
}

/** Stop hook: 0 lets the agent stop, 1 keeps it working (report on stderr). */
export async function stop(text, { tmpDir, now, runTests, stderr }) {
  const input = parseInput(text);
  if (!input) return 0;
  const file = noteFile(tmpDir, input.sessionId);
  const r = readNote(file);
  if (r.state === 'none') return 0;
  if (r.state === 'corrupt') {
    removeFile(file);
    return 0;
  }
  const n = r.note;
  if (now() - n.at > STALE_MS) {
    removeFile(file);
    return 0;
  }
  if (n.blocks >= MAX_BLOCKS) {
    removeFile(file);
    return 0;
  }

  let result;
  try {
    result = await runTests({ cwd: input.cwd || process.cwd(), timeoutMs: TEST_BUDGET_MS });
  } catch (err) {
    result = { code: 1, output: '', timedOut: false, error: err && err.message ? err.message : String(err) };
  }
  if (result && result.code === 0 && !result.timedOut && !result.error) {
    removeFile(file);
    return 0;
  }

  const blocks = n.blocks + 1;
  writeNote(file, { ...n, blocks });
  stderr.write(buildReport(result || {}, blocks));
  return 1;
}

function buildReport(result, blocks) {
  const lines = [`share-check: the share tests failed (stop ${blocks} of ${MAX_BLOCKS} allowed). Fix them, then finish again.`];
  if (result.timedOut) {
    lines.push(`share tests timed out after ${TEST_BUDGET_MS / 1000} s; run npm run test:share and look for the slow test`);
  }
  if (result.error) lines.push(`the test runner could not run: ${result.error}`);
  const f = parseFailures(result.output || '');
  if (f.names.length) {
    lines.push('failing tests:');
    for (const name of f.names.slice(0, 20)) lines.push(`  - ${name.slice(0, 200)}`);
    if (f.names.length > 20) lines.push(`  ... and ${f.names.length - 20} more`);
  } else if (f.tail) {
    lines.push('test output (last lines):', f.tail);
  }
  f.seeds.forEach((seed, i) => {
    lines.push(`reproduce a property failure: PBT_SEED=${seed} npm run test:share`);
    if (f.counterexamples[i]) lines.push(`  counterexample: ${f.counterexamples[i]}`);
  });
  return `${lines.join('\n')}\n`;
}

// A test line is "not ok N - name" (TAP) or "✖ name (12ms)" (spec reporter).
// Node prints a parent after its children, so a failing line is a parent
// (dropped) when the failing line just before it is indented deeper.
const TAP_FAIL = /^(\s*)not ok \d+ - (.*)$/;
const SPEC_FAIL = /^(\s*)✖ (.*?) \(\d+(?:\.\d+)?ms\)\s*$/;

function leafFailures(lines, re) {
  const found = [];
  for (const line of lines) {
    const m = re.exec(line);
    if (!m) continue;
    let name = m[2];
    if (/\s#\s*(SKIP|TODO)\b/i.test(name)) continue;
    name = name.replace(/\s+#\s.*$/, '').trim();
    found.push({ indent: m[1].length, name });
  }
  const names = [];
  found.forEach((e, i) => {
    if (i > 0 && found[i - 1].indent > e.indent) return;
    if (!names.includes(e.name)) names.push(e.name);
  });
  return names;
}

/** -> { names, seeds, counterexamples, tail } from the runner's combined output. */
export function parseFailures(output) {
  const text = String(output ?? '');
  const lines = text.split(/\r?\n/);
  let names = leafFailures(lines, TAP_FAIL);
  if (!names.length) names = leafFailures(lines, SPEC_FAIL);

  const seeds = [];
  const counterexamples = [];
  for (const m of text.matchAll(/PBT_FAIL seed=(-?\d+)([^\n]*)/g)) {
    if (seeds.includes(m[1])) continue;
    seeds.push(m[1]);
    counterexamples.push(m[2].trim().slice(0, 300));
  }
  const tail = names.length ? '' : lines.slice(-40).join('\n').slice(-4000);
  return { names, seeds, counterexamples, tail };
}

/**
 * Runs the share tests with no shell. On POSIX the child leads its own process
 * group so the budget kill reaches the per-file test processes too.
 */
export function runShareTests({
  cwd,
  timeoutMs = TEST_BUDGET_MS,
  spawn = nodeSpawn,
  platform = process.platform,
  killGroup = (pid, sig) => process.kill(-pid, sig),
}) {
  return new Promise((resolve) => {
    const posix = platform !== 'win32';
    let output = '';
    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ ...value, output });
    };
    const add = (chunk) => {
      output += chunk;
      if (output.length > OUTPUT_CAP) output = output.slice(-OUTPUT_CAP);
    };
    let child;
    const timer = setTimeout(() => {
      try {
        if (posix) killGroup(child.pid, 'SIGKILL');
        else child.kill();
      } catch {
        try {
          child.kill('SIGKILL');
        } catch {
          /* already gone */
        }
      }
      finish({ code: null, timedOut: true });
    }, timeoutMs);
    try {
      child = spawn(process.execPath, ['--test', '--test-reporter=tap', ...SHARE_TEST_GLOBS], {
        cwd,
        shell: false,
        detached: posix,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err) {
      add(String(err && err.message));
      finish({ code: 1, timedOut: false, error: String(err && err.message) });
      return;
    }
    child.stdout?.on('data', (c) => add(String(c)));
    child.stderr?.on('data', (c) => add(String(c)));
    child.on('error', (err) => {
      add(String(err.message));
      finish({ code: 1, timedOut: false, error: err.message });
    });
    child.on('close', (code) => finish({ code: code ?? 1, timedOut: false }));
  });
}
