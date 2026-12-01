// Fails the site build if an API key is in the built output.
// Two checks over every file in dist/: each value in .env.local
// (backend/env.js; DIAL_ENV_FILE in a worktree), and known key patterns.
// A finding names only the file and the key: never the value or the line.
// Usage: node tools/key-scan.mjs [dir]   (tools/build-site.mjs runs it too)
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENV_FILE, loadEnv } from '../backend/env.js';

// Shapes of keys this project or a common service uses. The TMDB read access
// token is a JWT; the TMDB v3 key and the BLS key are 32 hex characters.
export const PATTERNS = [
  ['JWT', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
  ['32-hex key', /\b(?:[0-9a-f]{32}|[0-9A-F]{32})\b/],
  ['AWS access key', /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}/],
  ['OpenAI or Anthropic key', /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{32,}/],
  ['Slack token', /\bxox[abposr]-[A-Za-z0-9-]{10,}/],
  ['Stripe live key', /\b[rs]k_live_[A-Za-z0-9]{16,}/],
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
];

// Values shorter than this are not keys and would match by chance.
export const MIN_VALUE_LENGTH = 8;

// Media are checked for key values but not read as text for patterns.
const BINARY = /\.(?:jpe?g|png|gif|webp|avif|ico|ogg|mp3|wav|m4a|woff2?|ttf|otf)$/i;

function files(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name))
    .sort();
}

// The .env.local values to look for, by key name. No file: no values.
export function envSecrets(file = ENV_FILE) {
  let env;
  try {
    env = loadEnv(file);
  } catch (err) {
    if (/not found/.test(err.message)) return null;
    throw err;
  }
  return Object.entries(env).filter(([, value]) => value.length >= MIN_VALUE_LENGTH);
}

// Every { file, key } found under dir; file is relative to dir.
export function scanForKeys(dir, { secrets = [], patterns = PATTERNS } = {}) {
  const found = [];
  const needles = secrets.map(([key, value]) => [key, Buffer.from(value, 'utf8')]);
  for (const path of files(dir)) {
    const body = readFileSync(path);
    const file = relative(dir, path);
    for (const [key, needle] of needles) {
      if (body.includes(needle)) found.push({ file, key });
    }
    if (BINARY.test(path)) continue;
    const text = body.toString('utf8');
    for (const [key, pattern] of patterns) {
      if (pattern.test(text)) found.push({ file, key });
    }
  }
  return found;
}

// Scans dir; throws an error listing file and key name for each finding.
export function assertNoKeys(dir, { envFile = ENV_FILE, log = console.log } = {}) {
  const secrets = envSecrets(envFile);
  if (secrets === null) log(`key-scan: no ${envFile}; checking key patterns only`);
  const found = scanForKeys(dir, { secrets: secrets ?? [] });
  if (found.length) {
    const lines = found.map(({ file, key }) => `  ${file}: ${key}`);
    throw new Error(`key-scan: API key found in the build:\n${lines.join('\n')}`);
  }
  return found;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = resolve(process.argv[2] ?? join(import.meta.dirname, '..', 'dist'));
  try {
    assertNoKeys(dir);
    console.log(`key-scan: no keys in ${dir}`);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
