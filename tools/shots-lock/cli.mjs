// node tools/shots-lock.mjs <command> [options]
//
//   run [--purpose text] [--timeout s] -- <command...>
//       wait for the lock, run the command under it, release when it ends
//       (also on Ctrl-C). Exits with the command's code. Best for agents.
//   acquire --pid $$ [--purpose text] [--timeout s]
//       wait for the lock and hold it for that PID (your shell) until
//       `release`. The hold goes stale when that PID exits.
//   release --pid $$     free the lock, only if that PID holds it
//   status               print who holds it
//
// Common options: --poll s (default 5), --path dir (default
// /tmp/dial-a-year-shots.lock, or $SHOTS_LOCK_PATH). Messages go to stderr.
import { spawn } from 'node:child_process';
import { constants } from 'node:os';
import { LOCK_PATH, OWNER_ENV, acquireLock, release, status } from './lock.mjs';

const USAGE = 'Usage: node tools/shots-lock.mjs run [--purpose text] [--timeout s] -- <command...>\n'
  + '       node tools/shots-lock.mjs acquire --pid $$ [--purpose text] [--timeout s]\n'
  + '       node tools/shots-lock.mjs release --pid $$\n'
  + '       node tools/shots-lock.mjs status';

const say = (line) => process.stderr.write(`shots-lock: ${line}\n`);

function parse(argv) {
  const [command, ...rest] = argv;
  const options = { command, path: LOCK_PATH, purpose: '', pid: process.ppid, timeoutMs: Infinity, pollMs: 5000, argv: [] };
  for (let i = 0; i < rest.length; i++) {
    const key = rest[i];
    if (key === '--') {
      options.argv = rest.slice(i + 1);
      break;
    }
    const value = rest[++i];
    if (value === undefined) throw new Error(`${key} needs a value\n${USAGE}`);
    if (key === '--path') options.path = value;
    else if (key === '--purpose') options.purpose = value;
    else if (key === '--pid') options.pid = Number(value);
    else if (key === '--timeout') options.timeoutMs = Number(value) * 1000;
    else if (key === '--poll') options.pollMs = Number(value) * 1000;
    else throw new Error(`Unknown option ${key}\n${USAGE}`);
  }
  if (!Number.isInteger(options.pid) || options.pid <= 0) throw new Error('--pid must be a process id');
  if (!(options.timeoutMs >= 0) || !(options.pollMs > 0)) throw new Error('--timeout and --poll are seconds');
  return options;
}

async function acquire({ path, purpose, pid, timeoutMs, pollMs }) {
  const now = status(path);
  if (now.held && now.owner.form === 'owner' && now.owner.pid === pid) {
    say(`already held by PID ${pid}`);
    return 0;
  }
  await acquireLock({ path, purpose, pid, timeoutMs, pollMs, log: say });
  say(`acquired ${path} for PID ${pid}${purpose ? ` "${purpose}"` : ''}`);
  return 0;
}

function releaseCommand({ path, pid }) {
  if (release(path, { pid })) {
    say(`released ${path}`);
    return 0;
  }
  say(`not released: ${status(path).text}, not PID ${pid}`);
  return 1;
}

async function run({ path, purpose, timeoutMs, pollMs, argv }) {
  if (!argv.length) throw new Error(`run needs a command after --\n${USAGE}`);
  const free = await acquireLock({ path, purpose: purpose || argv.join(' ').slice(0, 80), timeoutMs, pollMs, log: say });
  try {
    const child = spawn(argv[0], argv.slice(1), {
      stdio: 'inherit', env: { ...process.env, [OWNER_ENV]: String(process.pid), SHOTS_LOCK_PATH: path },
    });
    const forward = (signal) => child.kill(signal);
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, forward);
    const [code, signal] = await new Promise((resolve) => {
      child.once('error', (error) => {
        say(error.message);
        resolve([127, null]);
      });
      child.once('exit', (c, s) => resolve([c, s]));
    });
    return code ?? 128 + (constants.signals[signal] ?? 0);
  } finally {
    free();
  }
}

export async function main(argv) {
  const options = parse(argv);
  if (options.command === 'run') return run(options);
  if (options.command === 'acquire') return acquire(options);
  if (options.command === 'release') return releaseCommand(options);
  if (options.command === 'status') {
    process.stdout.write(`${status(options.path).text}\n`);
    return 0;
  }
  throw new Error(USAGE);
}
