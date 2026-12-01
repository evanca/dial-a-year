#!/usr/bin/env node
// Builds backend/sources/loc-index.json: the Chronicling America issues of
// 1940-1963 and the title and place of each paper.
//
// Why: the loc.gov JSON API answers this Mac with a Cloudflare bot check
// (403, `cf-mitigated: challenge`). The same Library of Congress publishes
// its bulk data as plain static files, with no challenge:
//   chroniclingamerica.loc.gov/data/ocr/metadata/   one small JSON per batch
//   tile.loc.gov/.../<batch>/data/batch_1.xml       issue dates of the batch
//   chroniclingamerica.loc.gov/data/bib-derivatives/<lccn>.xml   MARC record
// One polite request at a time, a User-Agent that names the project, and a
// wait of the length the server asks for after a 429. A 403 stops the run.
//
// Usage: node tools/loc-index.mjs [--cache <dir>]   (default .cache/loc-index)
// Resumable: each answer is cached in the directory.
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const OUT = join(ROOT, 'backend', 'sources', 'loc-index.json');
const FIRST = 1940;
const LAST = 1963;
const GAP_MS = 3000;
const UA = 'DialAYear/0.1 (+https://github.com/evanca/dial-a-year; one-off data build, 1 request per 3 s)';
const HOST = 'https://chroniclingamerica.loc.gov/data/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const argv = process.argv.slice(2);
const cacheDir = argv[0] === '--cache' ? argv[1] : join(ROOT, '.cache', 'loc-index');
mkdirSync(cacheDir, { recursive: true });

// Requests start at least GAP_MS apart, even with several downloads running
// at once (the batch files are large and slow, the request rate stays low).
let nextStart = 0;
async function turn() {
  const wait = nextStart - Date.now();
  nextStart = Math.max(Date.now(), nextStart) + GAP_MS;
  if (wait > 0) await sleep(wait);
}

// Text of a URL, or null on 404. Other failures throw; a 403 is a block.
async function get(url, tries = 3) {
  for (let i = 0; i < tries; i += 1) {
    await turn();
    let r;
    try { r = await fetch(url, { headers: { 'user-agent': UA }, redirect: 'follow' }); } catch { await sleep(3000 * (i + 1)); continue; }
    if (r.ok) return r.text();
    if (r.status === 404) return null;
    if (r.status === 403) throw new Error(`blocked 403 (${new URL(url).host})`);
    if (r.status !== 404) console.log(r.status, new URL(url).pathname.slice(-50), r.headers.get('retry-after'));
    if (r.status === 429) { await sleep(Math.min(120, Number(r.headers.get('retry-after')) || 30) * 1000); continue; }
    await sleep(3000 * (i + 1));
  }
  throw new Error(`failed after ${tries} tries (${new URL(url).host})`);
}

function cached(name, make) {
  const file = join(cacheDir, name);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  return make().then((v) => { writeFileSync(file, JSON.stringify(v)); return v; });
}

const issueRe = new RegExp(`<ndnp:issue lccn="(sn\\d+)" issueDate="((?:19[4-6]\\d)-\\d\\d-\\d\\d)" editionOrder="(\\d+)"`, 'g');
const inRange = (date) => { const y = Number(date.slice(0, 4)); return y >= FIRST && y <= LAST; };

// The batch file is `batch_1.xml` or `BATCH_1.xml` (the Library's own `dlc`
// batches). Both names are tried under the awardee in the batch name; only
// when neither exists is the batch's metadata read for the exact path.
async function batchXml(name) {
  const awardee = name.split('_')[0];
  const base = (a) => `https://tile.loc.gov/storage-services/service/ndnp/${a}/batch_${name}/data/`;
  const names = awardee === 'dlc' ? ['BATCH_1.xml', 'batch_1.xml'] : ['batch_1.xml', 'BATCH_1.xml'];
  for (const n of names) {
    const xml = await get(base(awardee) + n);
    if (xml !== null) return xml;
  }
  const meta = JSON.parse(await get(`${HOST}ocr/metadata/${name}.tar.bz2.json`));
  const [, , a, batch] = meta.identifier.split(':');
  const xml = await get(`https://tile.loc.gov/storage-services/service/ndnp/${a}/${batch}/data/${meta.batch_file.split('/').pop()}`);
  if (xml === null) throw new Error(`no batch file for ${name}`);
  return xml;
}

async function batchIssues(file) {
  const name = file.replace('.tar.bz2.json', '');
  return cached(`batch-${name}.json`, async () => {
    const xml = await batchXml(name);
    return [...xml.matchAll(issueRe)].filter((m) => inRange(m[2])).map((m) => [m[1], m[2], Number(m[3])]);
  });
}

const sub = (xml, tag, code) => xml.match(new RegExp(`tag="${tag}"[^>]*>(?:<subfield code="[^"]+">[^<]*</subfield>)*?<subfield code="${code}">([^<]*)</subfield>`))?.[1] ?? '';
const unesc = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).normalize('NFC').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const clean = (s) => unesc(s).replace(/\s*[/:;,.=]\s*$/, '').trim();

async function paper(lccn) {
  return cached(`marc-${lccn}.json`, async () => {
    const xml = await get(`${HOST}bib-derivatives/${lccn}.xml`);
    if (xml === null) return null;
    const place = clean(sub(xml, '260', 'a'));
    const cut = place.lastIndexOf(',');
    return { title: clean(sub(xml, '245', 'a')), city: cut < 0 ? place : place.slice(0, cut).trim(), state: cut < 0 ? '' : place.slice(cut + 1).trim() };
  });
}

const files = await cached('batches.json', async () => {
  const index = await get(`${HOST}ocr/metadata/`);
  return [...index.matchAll(/href="([^"]+\.json)"/g)].map((m) => m[1]);
});
console.log(`${files.length} batches`);

const issues = {};
const failed = [];
const WORKERS = 3;
let next = 0;
async function worker() {
  while (next < files.length) {
    const file = files[next++];
    try {
      for (const [lccn, date, ed] of await batchIssues(file)) {
        const key = `${lccn} ${date}`;
        if (!issues[key] || ed < issues[key][2]) issues[key] = [lccn, date, ed];
      }
    } catch (e) {
      if (/blocked/.test(e.message)) { console.error(e.message); process.exit(1); }
      failed.push(`${file}: ${e.message}`);
    }
  }
}
await Promise.all(Array.from({ length: WORKERS }, worker));

const papers = {};
for (const lccn of new Set(Object.values(issues).map((i) => i[0]))) {
  try {
    const p = await paper(lccn);
    if (p?.title) papers[lccn] = p;
  } catch (e) {
    if (/blocked/.test(e.message)) throw e;
    failed.push(`${lccn}: ${e.message} (its issues are left out; rerun to add them)`);
  }
}

// shortcut: the source shows 8 cards a year, one per paper and spread over the
// months, so the first issue of each month per paper is enough; upgrade if a
// card ever needs a chosen date.
const byYear = {};
const seen = new Set();
for (const [lccn, date, ed] of Object.values(issues).sort((a, b) => a[1].localeCompare(b[1]))) {
  if (!papers[lccn] || seen.has(`${lccn} ${date.slice(0, 7)}`)) continue;
  seen.add(`${lccn} ${date.slice(0, 7)}`);
  (byYear[date.slice(0, 4)] ??= []).push([lccn, date, ed]);
}
for (const y of Object.keys(byYear)) byYear[y].sort();

writeFileSync(OUT, `${JSON.stringify({ builtAt: new Date().toISOString().slice(0, 10), papers, issues: byYear })}\n`);
console.log(`${Object.keys(papers).length} papers, ${Object.values(byYear).reduce((n, a) => n + a.length, 0)} issues, ${failed.length} batches failed`);
for (const f of failed) console.log(f);
