// Builds year data into data/ from every registered source, then checks it.
// Usage: npm run data -- --years 1985,1990-1999 [--only movies,mystery] [--skip loc,bls] [--no-sample]
// --only rebuilds just those topics of years already built: only the sources
// covering them run, and every other topic file stays byte for byte.
// --no-sample leaves out the fake source, so a topic no real source covers
// for that year (news after 1963) is listed as missing instead of filled
// with sample data.
// A skipped source makes no request; its topics are listed as failed
// (`loc: skipped`) unless another source fills them, never filled from
// another year. A year outside the source's coverage stays missing
// (`loc: outside coverage`). For an API that is blocking the build,
// skip it with --skip.
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildYear } from '../backend/build.js';
import { checkData } from '../backend/check.js';
import { DataError } from '../backend/fetch/client.js';
import { createSources } from '../backend/sources/index.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'data');

const listArg = (name) => {
  const at = process.argv.indexOf(name);
  return at < 0 ? [] : String(process.argv[at + 1] ?? '').split(',').filter(Boolean);
};
// 1985 or a range 1990-1999.
const years = listArg('--years').flatMap((y) => {
  const [a, b = a] = y.split('-').map(Number);
  return Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
});
const only = listArg('--only');
const skip = new Set(listArg('--skip'));
const noSample = process.argv.includes('--no-sample');
if (!years.length) {
  console.error('usage: npm run data -- --years 1985,1990-1999 [--only movies,mystery] [--skip loc,bls] [--no-sample]');
  process.exit(2);
}
const sources = createSources().filter((s) => !(noSample && s.id === 'fake')).map((s) => (skip.has(s.id)
  ? { ...s, fetchYear: async () => { throw new DataError({ source: s.id, kind: 'skipped' }); } }
  : s));

for (const year of years) {
  const index = await buildYear(year, { sources, outDir, only: only.length ? only : undefined });
  const gaps = index.unavailable.map((u) => `${u.topic} ${u.status}${u.reason ? ` (${u.reason})` : ''}`).join(', ');
  console.log(`data: ${year}: ${index.topics.length} topics written${gaps ? `; ${gaps}` : ''}`);
}

const problems = checkData(outDir);
problems.forEach((p) => console.error(p));
process.exit(problems.length ? 1 : 0);
