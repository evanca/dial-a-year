// API keys for the data build, read from the git-ignored .env.local at the
// repo root. Build-time only: nothing under src/ or
// app/ may import this (tests/security/env-imports.test.js). Values
// never go into process.env, errors or logs; errors name the key and file.
// A git worktree has no .env.local of its own: DIAL_ENV_FILE names the file
// to read instead (the main clone's), so no key is copied or linked into it.
import { readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
export const ENV_FILE = process.env.DIAL_ENV_FILE ? resolve(process.env.DIAL_ENV_FILE) : join(ROOT, '.env.local');

// Every key a source reads. Listed in .env.example.
export const KEYS = ['TMDB_READ_ACCESS_TOKEN', 'TMDB_API_KEY', 'BLS_API_KEY'];

const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const shown = (file) => relative(process.cwd(), file) || file;

// KEY=value lines. Blank lines and lines starting with # are skipped; an
// optional `export ` prefix is allowed. A value may be wrapped in single or
// double quotes and may contain `=`. An unquoted value ends at ` #`.
export function parseEnv(text, file = ENV_FILE) {
  const env = {};
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const eq = line.indexOf('=');
    const name = (eq < 0 ? line : line.slice(0, eq)).replace(/^export\s+/, '').trim();
    if (eq < 0 || !NAME.test(name)) {
      throw new Error(`env: ${shown(file)} line ${i + 1} is not KEY=value`);
    }
    let value = line.slice(eq + 1).trim();
    const quote = value[0];
    if ((quote === '"' || quote === "'") && value.length > 1 && value.endsWith(quote)) {
      value = value.slice(1, -1);
    } else if (quote === '"' || quote === "'") {
      throw new Error(`env: ${shown(file)} line ${i + 1} (${name}) has an unclosed quote`);
    } else {
      value = value.replace(/\s+#.*$/, '');
    }
    env[name] = value;
  });
  return env;
}

export function loadEnv(file = ENV_FILE) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT') throw new Error(`env: cannot read ${shown(file)} (${err.code})`);
    throw new Error(`env: ${shown(file)} not found. Copy .env.example to .env.local and fill in the keys.`);
  }
  return parseEnv(text, file);
}

// One key's value, or an error naming the key and the file.
export function requireKey(name, { file = ENV_FILE, env } = {}) {
  const value = (env ?? loadEnv(file))[name];
  if (!value) throw new Error(`env: ${name} is missing or empty in ${shown(file)}`);
  return value;
}

// A key a source can work without (BLS v1 needs none): its value, or null
// when the file or the key is absent. A file that does not parse still throws.
export function optionalKey(name, { file = ENV_FILE, env } = {}) {
  if (env) return env[name] || null;
  try {
    return loadEnv(file)[name] || null;
  } catch (err) {
    if (/not found/.test(err.message)) return null;
    throw err;
  }
}
