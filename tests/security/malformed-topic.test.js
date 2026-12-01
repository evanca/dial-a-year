// Malformed and hostile year files: the client reads data/ as
// untrusted input. Every case here is a file a broken or compromised build
// could serve; none may reach a renderer as markup, a script URL or an
// unbounded list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createTopicLoader } from '../../src/artifacts/loader.js';
import { back } from '../../src/artifacts/render.js';
import { findAll } from '../../src/artifacts/tree.js';
import { readManifest } from '../../src/artifacts/media.js';
import { readIndex } from '../../src/year-data/year-index.js';
import { MAX_ARTIFACTS, readArtifact, readTopicFile } from '../../src/year-data/read-topic.js';
import { trustedUrl } from '../../src/year-data/trusted-url.js';

const source = { title: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/1985' };
const artifact = (extra = {}) => ({
  id: 'a-1', category: 'events', title: 'Live Aid', summary: 'A concert.', quality: 'verified', sources: [source], ...extra,
});
const file = (artifacts) => ({ schemaVersion: 1, year: 1985, topic: 'events', generatedAt: '2026-10-31T00:00:00Z', artifacts });

test('every committed topic file passes the client check unchanged', () => {
  let files = 0;
  for (const year of readdirSync('data').filter((d) => /^\d{4}$/.test(d))) {
    for (const name of readdirSync(`data/${year}`).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
      const doc = JSON.parse(readFileSync(`data/${year}/${name}`, 'utf8'));
      assert.deepEqual(readTopicFile(doc, year, name.slice(0, -5)), doc, `${year}/${name}`);
      files += 1;
    }
  }
  assert.ok(files > 0);
});

test('only https links on the data hosts are trusted', () => {
  assert.equal(trustedUrl('https://en.wikipedia.org/wiki/1985'), 'https://en.wikipedia.org/wiki/1985');
  const bad = [
    'javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'data:text/html,<script>x</script>',
    'vbscript:x', 'http://en.wikipedia.org/wiki/1985', 'https://evil.example/', 'https://en.wikipedia.org.evil.example/',
    'https://user:pw@en.wikipedia.org/', '//en.wikipedia.org/wiki/x', `https://en.wikipedia.org/${'a'.repeat(2001)}`,
    '', null, 42, {}, ['https://en.wikipedia.org/'],
  ];
  for (const url of bad) assert.equal(trustedUrl(url), null, String(url).slice(0, 60));
});

test('a script or off-list URL is dropped; the text it labels stays', () => {
  const out = readArtifact(artifact({
    externalUrl: 'javascript:alert(document.cookie)',
    sources: [{ title: 'Evil', url: 'data:text/html,x' }, source],
    media: [{ url: 'https://evil.example/x.jpg', alt: 'Alt', rights: 'PD' }],
    audio: { url: 'javascript:alert(1)', rights: 'PD' },
  }));
  assert.equal(out.externalUrl, undefined);
  assert.equal(out.audio, undefined);
  assert.deepEqual(out.sources, [{ title: 'Evil' }, source]);
  assert.deepEqual(out.media, [{ alt: 'Alt', rights: 'PD' }]);
  // The back links the first source only; it lost its URL, so no link at all.
  const links = (a) => findAll(back(a), ([tag]) => tag === 'a').map(([, props]) => props.href);
  assert.deepEqual(links(out), []);
  assert.deepEqual(links({ ...out, sources: [source] }), [source.url]);
});

test('oversize or wrong-typed required text refuses the artifact', () => {
  const bad = [
    { title: 'x'.repeat(401) }, { title: '' }, { title: 42 }, { title: ['<b>x</b>'] }, { summary: 'x'.repeat(2001) },
    { summary: null }, { id: '../../etc' }, { id: '__proto__' }, { id: 'A'.repeat(81) }, { quality: 'gold' },
    { category: 'weather' },
  ];
  for (const extra of bad) assert.equal(readArtifact(artifact(extra)), null, JSON.stringify(extra).slice(0, 60));
  for (const junk of [null, 'x', 42, [], true]) assert.equal(readArtifact(junk), null, String(junk));
});

test('bad optional fields are dropped, not trusted', () => {
  const out = readArtifact(artifact({
    date: '1985-07-13<script>', country: 'usa', facts: 'not a list', media: [{ alt: 1 }],
    audio: { url: 'https://en.wikipedia.org/a.ogg', rights: 'PD', durationSeconds: 1e9 }, extra: '<img onerror=x>',
  }));
  assert.equal(out.date, undefined);
  assert.equal(out.country, undefined);
  assert.equal(out.facts, undefined);
  assert.deepEqual(out.media, []);
  assert.deepEqual(out.audio, { url: 'https://en.wikipedia.org/a.ogg', rights: 'PD' });
  assert.equal('extra' in out, false);
});

test('huge lists are capped at the schema limits without reading the rest', () => {
  const facts = Array.from({ length: 100_000 }, (_, i) => ({ label: `L${i}`, value: 'v' }));
  const sources = Array.from({ length: 10_000 }, () => source);
  const out = readArtifact(artifact({ facts, sources, media: Array(5000).fill({ alt: 'a', rights: 'r' }) }));
  assert.equal(out.facts.length, 12);
  assert.equal(out.sources.length, 10);
  assert.equal(out.media.length, 6);
  assert.equal(readTopicFile(file(Array(MAX_ARTIFACTS + 1).fill(artifact())), 1985, 'events'), null);
  assert.equal(readTopicFile(file(Array(MAX_ARTIFACTS).fill(artifact())), 1985, 'events').artifacts.length, MAX_ARTIFACTS);
});

test('a file of junk, another year or another topic is refused', () => {
  assert.equal(readTopicFile(file([{ title: 1 }, null, 'x']), 1985, 'events'), null);
  assert.equal(readTopicFile(file([artifact()]), 1986, 'events'), null);
  assert.equal(readTopicFile(file([artifact()]), 1985, 'music'), null);
  assert.equal(readTopicFile({ ...file([]), artifacts: { length: 1 } }, 1985, 'events'), null);
  for (const junk of [null, [], 'x', 1985]) assert.equal(readTopicFile(junk, 1985, 'events'), null);
  const mixed = readTopicFile(file([artifact(), { ...artifact(), title: null }]), 1985, 'events');
  assert.equal(mixed.artifacts.length, 1, 'one bad artifact does not sink the file');
});

test('the loader hands the panel the cleaned file, never the raw one', async () => {
  const hostile = file([artifact({ externalUrl: 'javascript:alert(1)' }), { id: 'x', title: { toString: 1 } }]);
  const fetch = async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => hostile });
  const data = await createTopicLoader({ fetch, base: 'https://d.test/data/', cache: null })(1985, 'events');
  assert.equal(data.artifacts.length, 1);
  assert.equal(data.artifacts[0].externalUrl, undefined);
});

test('index.json: junk rows, long reasons and unknown topics are dropped', () => {
  const topics = [
    ...Array(10_000).fill({ topic: 'evil', file: 'evil.json' }),
    { topic: 'music', file: '../../secret.json' }, { topic: 'events', file: 'events.json', contentVersion: '<x>' },
  ];
  const out = readIndex({ year: 1985, topics, unavailable: [{ topic: 'news', status: 'failed', reason: 'r'.repeat(5000) }] }, 1985);
  assert.deepEqual(out.topics.map((t) => t.topic), ['events']);
  assert.equal(out.topics[0].version, null);
  assert.equal(out.unavailable.find((u) => u.topic === 'news').reason.length, 120);
});

test('media manifest: no paths, no odd ids, a bounded list', () => {
  const items = JSON.parse('{"__proto__": {"file": "x.jpg"}, "a": {"file": "../../x.jpg"}, "b": {"file": "b.svg"}, "c": {"file": "c.jpg", "credit": 7}}');
  for (let i = 0; i < 1000; i++) items[`p-${i}`] = { file: `p-${i}.jpg` };
  const out = readManifest({ year: 1985, items }, 1985);
  assert.equal(Object.getPrototypeOf(out), Object.prototype);
  assert.equal(out.a, undefined);
  assert.equal(out.b, undefined);
  // The licence is kept (the tunnel flies only PD and CC0); missing is null.
  assert.deepEqual(out.c, { file: 'c.jpg', credit: null, license: null });
  assert.ok(Object.keys(out).length <= 350);
});
