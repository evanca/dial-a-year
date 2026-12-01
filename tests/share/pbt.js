// Seeded property-test helper (D11). No framework: a small
// deterministic generator and a `forAll` that shrinks and reports the seed.
// The file name does not end in `.test.js`, so no test glob runs it.
import { inspect } from 'node:util';

export const DEFAULT_SEED = 293;
export const MIN_CASES = 200;
const MAX_SHRINK = 500;
const MAX_INPUT = 2000;

// PBT_SEED: unset gives DEFAULT_SEED. A set value (even empty) must be an integer.
export function seed(env = process.env) {
  const raw = env.PBT_SEED;
  if (raw === undefined) return DEFAULT_SEED;
  const n = Number(raw);
  if (!/^-?\d+$/.test(raw) || !Number.isSafeInteger(n)) {
    throw new Error(`PBT_SEED must be an integer, got "${raw}"`);
  }
  return n;
}

// mulberry32: a 32-bit state, any integer seed maps in with `>>> 0`.
export function rng(seedValue) {
  let state = seedValue >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  const bool = () => next() < 0.5;
  const pick = (list) => list[int(0, list.length - 1)];
  const string = (alphabet, min, max) => {
    const chars = [...alphabet];
    const length = int(min, max);
    let out = '';
    for (let i = 0; i < length; i += 1) out += pick(chars);
    return out;
  };
  const shuffle = (list) => {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = int(0, i);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  return { seed: seedValue, next, int, bool, pick, string, shuffle };
}

export function shrinkString(value) {
  if (typeof value !== 'string' || value.length === 0) return [];
  const chars = [...value];
  const out = [];
  if (chars.length > 1) {
    const half = Math.ceil(chars.length / 2);
    out.push(chars.slice(0, half).join(''), chars.slice(half).join(''));
  }
  for (let i = 0; i < chars.length; i += 1) out.push([...chars.slice(0, i), ...chars.slice(i + 1)].join(''));
  return out;
}

export function shrinkList(value) {
  if (!Array.isArray(value) || value.length === 0) return [];
  const out = [];
  if (value.length > 1) {
    const half = Math.ceil(value.length / 2);
    out.push(value.slice(0, half), value.slice(half));
  }
  for (let i = 0; i < value.length; i += 1) out.push([...value.slice(0, i), ...value.slice(i + 1)]);
  return out;
}

function show(value) {
  let text;
  try {
    text = JSON.stringify(value);
  } catch {
    text = undefined;
  }
  if (text === undefined) text = inspect(value, { depth: 4, breakLength: Infinity });
  return text.length > MAX_INPUT ? `${text.slice(0, MAX_INPUT)}...` : text;
}

// A property fails by throwing or by returning false.
function failure(prop, input) {
  try {
    if (prop(input) === false) return new Error('property returned false');
    return null;
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error));
  }
}

export function forAll(name, cases, gen, prop, opts = {}) {
  if (!Number.isInteger(cases) || cases < MIN_CASES) {
    throw new Error(`forAll needs at least ${MIN_CASES} cases, got ${cases}`);
  }
  const used = opts.seed ?? seed();
  const r = rng(used);
  for (let i = 1; i <= cases; i += 1) {
    const input = gen(r);
    let error = failure(prop, input);
    if (!error) continue;
    let smallest = input;
    if (opts.shrink) {
      let steps = 0;
      let progressed = true;
      while (progressed && steps < MAX_SHRINK) {
        progressed = false;
        for (const candidate of opts.shrink(smallest)) {
          steps += 1;
          const again = failure(prop, candidate);
          if (again) {
            smallest = candidate;
            error = again;
            progressed = true;
            break;
          }
          if (steps >= MAX_SHRINK) break;
        }
      }
    }
    const lines = [`PBT_FAIL seed=${used} case=${i}/${cases} property=${JSON.stringify(name)} input=${show(smallest)}`];
    if (smallest !== input) lines.push(`  first failing input: ${show(input)}`);
    lines.push(`  cause: ${String(error.message).split('\n')[0]}`);
    lines.push(`  Reproduce: PBT_SEED=${used} npm run test:share`);
    throw new Error(lines.join('\n'));
  }
}
