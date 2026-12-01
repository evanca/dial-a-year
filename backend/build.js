// Runs every source for a year and writes data/<year>/<topic>.json plus
// index.json. A source that throws is logged and skipped: the year still
// builds from the others, and index.json lists the gap under `unavailable`
// instead of the topic (the file loads even if one source fails).
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { validate } from './validate.js';
import {
  SCHEMA_VERSION, TOPICS, contentVersionOf, indexSchema, isPlayableYear, themeFor, topicSchema,
} from './schemas.js';

const write = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

// The longest one source may take for one year, retries and rate-limit waits
// included. Past it the source counts as down.
export const SOURCE_TIMEOUT_MS = 5 * 60_000;

// A gap's reason, safe to publish: a FetchError/DataError reason names the
// source and error kind only; anything else is reduced to the source id.
const reasonOf = (source, err) =>
  (typeof err?.reason === 'string' ? err.reason : `${source.id}: ${err?.name === 'TimeoutError' ? 'timeout' : 'error'}`).slice(0, 200);

async function fetchAll(sources, year, { signal, log, sourceTimeoutMs }) {
  return Promise.all(sources.map(async (source) => {
    // A year outside the source's records: nothing to ask, nothing to fail.
    if (source.covers && !source.covers(year)) return { source, artifacts: [], outside: true };
    const limit = AbortSignal.timeout(sourceTimeoutMs);
    try {
      const artifacts = await source.fetchYear(year, { signal: signal ? AbortSignal.any([signal, limit]) : limit });
      if (!Array.isArray(artifacts)) throw new Error('fetchYear must return an array');
      return { source, artifacts };
    } catch (err) {
      log(`data: ${year}: source ${source.id} failed, skipped: ${err.message}`);
      return { source, failed: reasonOf(source, err) };
    }
  }));
}

// The artifacts every working source gave for one topic; ids stay unique.
// `fields` are the file-level fields a working source adds to the topic's
// file (`source.fields[topic]`, e.g. the prices `reference`).
function collect(results, topic) {
  const covering = results.filter((r) => r.source.topics.includes(topic));
  const seen = new Set();
  const artifacts = covering
    .flatMap((r) => r.artifacts ?? [])
    .filter((a) => a?.category === topic && !seen.has(a.id) && seen.add(a.id));
  const failed = covering.filter((r) => r.failed).map((r) => r.failed);
  const fields = Object.assign({}, ...covering.filter((r) => !r.failed).map((r) => r.source.fields?.[topic]));
  return { artifacts, fields, failed: failed.length ? failed.join('; ').slice(0, 200) : null, covering };
}

// Why a topic has no file. Every covering source outside its years is a
// coverage gap (`missing`), named after the sources.
function gapReason({ failed, covering }, errors) {
  if (failed) return failed;
  if (errors.length) return 'invalid data';
  if (!covering.length) return 'no source covers this topic';
  if (covering.every((r) => r.outside)) return covering.map((r) => `${r.source.id}: outside coverage`).join('; ').slice(0, 200);
  return 'sources returned nothing';
}

// `only` rebuilds just those topics: only the sources covering them run, and
// every other topic keeps its file and its index.json row untouched. It needs
// the year's existing index.json.
export async function buildYear(year, {
  sources, outDir, now = new Date(), signal, log = console.error, sourceTimeoutMs = SOURCE_TIMEOUT_MS, only,
}) {
  if (!isPlayableYear(year)) throw new Error(`data: ${year} is not a playable year`);
  const dir = join(outDir, String(year));
  const oldIndex = only ? readJson(join(dir, 'index.json')) : null;
  if (only && !oldIndex) throw new Error(`data: ${year}/index.json is missing; build the whole year first`);
  mkdirSync(dir, { recursive: true });
  const running = only ? sources.filter((s) => s.topics.some((t) => only.includes(t))) : sources;
  const results = await fetchAll(running, year, { signal, log, sourceTimeoutMs });
  const topics = [];
  const unavailable = [];

  for (const topic of TOPICS) {
    if (only && !only.includes(topic)) {
      const row = oldIndex.topics.find((t) => t.topic === topic);
      if (row) topics.push(row);
      else unavailable.push(...oldIndex.unavailable.filter((u) => u.topic === topic));
      continue;
    }
    const file = join(dir, `${topic}.json`);
    const gap = collect(results, topic);
    const { artifacts, fields, failed } = gap;
    const contentVersion = contentVersionOf(artifacts);
    // An unchanged topic keeps its old date, so a rebuild changes no bytes.
    const old = readJson(file);
    const generatedAt = old?.contentVersion === contentVersion ? old.generatedAt : now.toISOString();
    const doc = { schemaVersion: SCHEMA_VERSION, year, topic, contentVersion, generatedAt, ...fields, artifacts };
    const errors = artifacts.length ? validate(topicSchema, doc) : [];
    errors.forEach((e) => log(`data: ${year}/${topic}.json: ${e.path} ${e.message}`));

    if (!artifacts.length || errors.length) {
      unavailable.push({ topic, status: failed || errors.length ? 'failed' : 'missing', reason: gapReason(gap, errors) });
      if (existsSync(file)) rmSync(file);
      continue;
    }
    write(file, doc);
    topics.push({ topic, file: `${topic}.json`, contentVersion, generatedAt, count: artifacts.length });
  }

  const dates = topics.map((t) => t.generatedAt).sort();
  // `images` is written by tools/mirror-media.mjs, which runs after this
  // build; a rebuild keeps it until the next mirror run updates it.
  const images = (oldIndex ?? readJson(join(dir, 'index.json')))?.images;
  const index = {
    schemaVersion: SCHEMA_VERSION,
    year,
    theme: themeFor(year),
    generatedAt: dates.at(-1) ?? now.toISOString(),
    topics,
    unavailable,
    ...(typeof images === 'boolean' ? { images } : {}),
  };
  const errors = validate(indexSchema, index);
  if (errors.length) throw new Error(`data: ${year}/index.json is invalid: ${errors[0].path} ${errors[0].message}`);
  write(join(dir, 'index.json'), index);
  return index;
}
