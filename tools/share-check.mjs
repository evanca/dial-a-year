// Thin CLI for the Share_Check hooks: `note` (PostFileSave) and `stop` (Stop).
// The logic is in share-check-rules.mjs. This file never blocks on its own bug.
import os from 'node:os';
import { note, stop, runShareTests } from './share-check-rules.mjs';

async function readStdin() {
  if (process.stdin.isTTY) return '';
  let text = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) text += chunk;
  return text;
}

const [mode] = process.argv.slice(2);
try {
  const text = await readStdin();
  const deps = { tmpDir: os.tmpdir(), now: Date.now, runTests: runShareTests, stderr: process.stderr };
  process.exitCode = mode === 'note' ? note(text, deps) : mode === 'stop' ? await stop(text, deps) : 0;
} catch (err) {
  process.stderr.write(`share-check: internal error, not blocking: ${err.message}\n`);
  process.exitCode = 0;
}
