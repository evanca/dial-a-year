import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createMediaIndex, imageFor, imagesFrom, readManifest } from '../../src/artifacts/media.js';

test('manifest entries must be plain file names; credits are capped', () => {
  const items = readManifest({
    year: 1985,
    items: {
      a: { file: 'a.jpg', credit: 'Photo: X · PD' },
      b: { file: '../../etc/passwd' },
      c: { file: 'c.svg' },
      d: { file: 'd.png', credit: 'x'.repeat(500) },
    },
  }, 1985);
  assert.deepEqual(Object.keys(items), ['a', 'd']);
  assert.equal(items.d.credit.length, 200);
  assert.deepEqual(readManifest({ year: 1999, items: { a: { file: 'a.jpg' } } }, 1985), {}, 'wrong year');
  assert.deepEqual(readManifest(null, 1985), {});
});

test('a manifest keeps only a Commons or English Wikipedia file page as the source link', () => {
  const page = (url) => readManifest({ year: 1985, items: { a: { file: 'a.jpg', credit: 'C', page: url } } }, 1985).a.page;
  assert.equal(page('https://commons.wikimedia.org/wiki/File%3AKargil_war.jpg'), 'https://commons.wikimedia.org/wiki/File%3AKargil_war.jpg');
  assert.equal(page('https://en.wikipedia.org/wiki/File:Twin_Falls_saucer_hoax.png'), 'https://en.wikipedia.org/wiki/File:Twin_Falls_saucer_hoax.png');
  for (const bad of ['https://evil.example/wiki/File:x.jpg', 'http://commons.wikimedia.org/wiki/File:x.jpg',
    'https://commons.wikimedia.org/wiki/Main_Page', 'javascript:alert(1)', 42, undefined]) {
    assert.equal(page(bad), undefined, String(bad));
  }
  const artifact = { id: 'a', media: [{ alt: 'Alt' }] };
  assert.equal(imageFor(artifact, { a: { file: 'a.jpg', credit: 'C', page: 'https://commons.wikimedia.org/wiki/File:x.jpg' } }, 1985).page,
    'https://commons.wikimedia.org/wiki/File:x.jpg');
});

test('imageFor: our own path, alt from the data, null without an entry', () => {
  const artifact = { id: 'a', title: 'T', media: [{ alt: 'Alt' }] };
  assert.deepEqual(imageFor(artifact, { a: { file: 'a.jpg', credit: 'C' } }, 1985),
    { src: '/media/1985/a.jpg', alt: 'Alt', credit: 'C' });
  assert.equal(imageFor(artifact, {}, 1985), null);
  assert.equal(imageFor({ id: 'a', title: 'T' }, { a: { file: 'a.jpg' } }, 1985), null);
});

const reply = (status, body) => ({ ok: status === 200, status, json: async () => body });

test('a missing manifest means no images (cached); a network error is retried next time', async () => {
  let calls = 0;
  const mediaFor = createMediaIndex({ base: 'http://x/media/', fetch: async () => { calls += 1; return reply(404); } });
  assert.deepEqual(await mediaFor(1999), {});
  assert.deepEqual(await mediaFor(1999), {});
  assert.equal(calls, 1);

  let fail = true;
  const flaky = createMediaIndex({
    base: 'http://x/media/',
    fetch: async () => {
      if (fail) throw new TypeError('offline');
      return reply(200, { year: 1985, items: { a: { file: 'a.jpg' } } });
    },
  });
  assert.deepEqual(await flaky(1985), {});
  fail = false;
  assert.deepEqual(Object.keys(await flaky(1985)), ['a']);
});

test('a year whose index says images: false asks for no manifest (no expected 404)', async () => {
  const asked = [];
  const flags = { 1950: false, 1985: true };
  const mediaFor = createMediaIndex({
    base: 'http://x/media/',
    imagesFor: (year) => flags[year] ?? null,
    fetch: async (url) => { asked.push(url); return reply(200, { year: 1985, items: { a: { file: 'a.jpg' } } }); },
  });
  assert.deepEqual(await mediaFor(1950), {});
  assert.deepEqual(Object.keys(await mediaFor(1985)), ['a']);
  await mediaFor(1999); // unknown: still asks
  assert.deepEqual(asked, ['http://x/media/1985/manifest.json', 'http://x/media/1999/manifest.json']);
});

test('imagesFrom reads the selected year only, null before its index', () => {
  const data = { state: { year: 1950, images: false } };
  assert.equal(imagesFrom(data)(1950), false);
  assert.equal(imagesFrom(data)('1950'), false);
  assert.equal(imagesFrom(data)(1985), null);
  assert.equal(imagesFrom({ state: { year: 1950, images: null } })(1950), null);
  assert.equal(imagesFrom({ state: null })(1950), null);
});

test('every index.json records images exactly when media/{year}/manifest.json exists', () => {
  for (const year of readdirSync('data').filter((d) => /^\d{4}$/.test(d))) {
    const index = JSON.parse(readFileSync(`data/${year}/index.json`, 'utf8'));
    assert.equal(index.images, existsSync(`media/${year}/manifest.json`), year);
  }
});

test('every committed manifest points at files that exist, all same-origin and small', () => {
  // Year folders only: a checkout can hold stray files such as .DS_Store.
  for (const year of readdirSync('media').filter((d) => /^\d{4}$/.test(d))) {
    const doc = JSON.parse(readFileSync(`media/${year}/manifest.json`, 'utf8'));
    const items = readManifest(doc, Number(year));
    assert.equal(Object.keys(items).length, Object.keys(doc.items).length, `${year}: every entry is valid`);
    for (const { file, credit } of Object.values(items)) {
      assert.ok(statSync(`media/${year}/${file}`).size <= 400 * 1024, file);
      assert.match(credit, /^Photo: /, file);
    }
  }
});

test('imageFor: a movie shows its TMDB poster from the CDN, only for a strict URL', () => {
  const url = 'https://image.tmdb.org/t/p/w500/hJmmgKnY0NaJKVP7Glb4ciAzXWr.jpg';
  const movie = { id: 'tmdb-1', title: 'T', category: 'movies', media: [{ alt: 'Poster', url }] };
  assert.deepEqual(imageFor(movie, {}, 1985), { src: url, alt: 'Poster', credit: 'Poster: its studio or rights holder, via TMDB' });
  for (const bad of ['https://image.tmdb.org/t/p/original/hJmmgKnY0NaJKVP7Glb4ciAzXWr.jpg', 'http://image.tmdb.org/t/p/w500/hJmmgKnY0NaJKVP7Glb4ciAzXWr.jpg',
    'https://evil.example/t/p/w500/hJmmgKnY0NaJKVP7Glb4ciAzXWr.jpg', `${url}?x=1`, 'https://image.tmdb.org/t/p/w500/a.svg']) {
    assert.equal(imageFor({ ...movie, media: [{ alt: 'P', url: bad }] }, {}, 1985), null, bad);
  }
  assert.equal(imageFor({ ...movie, category: 'people' }, {}, 1985), null);
});
