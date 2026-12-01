// CC BY and CC BY-SA images show author, licence name and a licence link
// beside the image. Links come only from the allowlist in
// src/artifacts/licences.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { credit } from '../../src/artifacts/render.js';
import { imageFor, readManifest } from '../../src/artifacts/media.js';
import { LICENCE_URLS, licenceUrl } from '../../src/artifacts/licences.js';
import { findAll, textOf } from '../../src/artifacts/tree.js';

const anchors = (tree) => findAll(tree, ([tag]) => tag === 'a');

test('a CC BY-SA credit shows the author and links the licence name to its deed', () => {
  const tree = credit({ credit: 'Photo: TUBS · CC BY-SA 3.0', license: 'CC BY-SA 3.0' });
  assert.match(textOf(tree), /^Photo: TUBS · CC BY-SA 3\.0 ↗/);
  const [a] = anchors(tree);
  assert.equal(a[1].href, 'https://creativecommons.org/licenses/by-sa/3.0/');
  assert.equal(a[1].target, '_blank');
  assert.equal(a[1].rel, 'noopener noreferrer');
});

test('a licence outside the allowlist, or public domain, stays plain text', () => {
  for (const license of ['Public domain', 'PD', 'https://evil.example/', 'constructor', undefined]) {
    const tree = credit({ credit: `Photo: X · ${license}`, license });
    assert.equal(anchors(tree).length, 0, String(license));
    assert.equal(textOf(tree), `Photo: X · ${license}`);
  }
});

test('a ported CC BY or CC BY-SA licence links its own deed; anything else like it stays plain text', () => {
  assert.equal(licenceUrl('CC BY 2.5 ar'), 'https://creativecommons.org/licenses/by/2.5/ar/');
  assert.equal(licenceUrl('CC BY-SA 3.0 igo'), 'https://creativecommons.org/licenses/by-sa/3.0/igo/');
  assert.equal(licenceUrl('CC BY-SA 2.0 de'), 'https://creativecommons.org/licenses/by-sa/2.0/de/');
  for (const name of ['CC BY 4.0 ar', 'CC BY-NC 2.5 ar', 'CC BY 2.5 ARG', 'CC BY 2.5 a/', 'CC BY 2.5 ar ', 'cc by 2.5 ar']) {
    assert.equal(licenceUrl(name), null, name);
  }
});

// Creative Commons deeds, the official pages of the government licences, and
// Commons licence templates where a provider has no stable terms page.
const LICENCE_HOSTS = new Set(['creativecommons.org', 'www.nationalarchives.gov.uk', 'www.oman.om', 'www.kogl.or.kr',
  'commons.wikimedia.org', 'www.flickr.com']);

test('every allowlisted licence URL is an https page on a known licence host', () => {
  for (const [name, url] of Object.entries(LICENCE_URLS)) {
    const parsed = new URL(url);
    assert.equal(parsed.protocol, 'https:', name);
    assert.ok(LICENCE_HOSTS.has(parsed.hostname), `${name}: ${parsed.hostname}`);
    if (parsed.hostname === 'commons.wikimedia.org') assert.match(parsed.pathname, /^\/wiki\/Template:/, name);
  }
});

test('the author links to the file page and the licence to its terms', () => {
  const page = 'https://commons.wikimedia.org/wiki/File%3AKargil_war.jpg';
  const tree = credit({ credit: 'Photo: Indian Army · GODL-India', license: 'GODL-India', page });
  assert.match(textOf(tree), /^Photo: Indian Army ↗.* · GODL-India ↗/);
  const [who, terms] = anchors(tree);
  assert.equal(who[1].href, page);
  assert.equal(terms[1].href, 'https://commons.wikimedia.org/wiki/Template:GODL-India');
  const plain = credit({ credit: 'Photo: X · Public domain', license: 'Public domain', page });
  assert.equal(anchors(plain).length, 1, 'public domain: only the file page link');
});

// Every licence that asks for attribution: the CC BY family and the
// licences cleared in tools/media-licences.mjs.
const NEEDS_LINK = /^(?:CC BY|CC SA|GODL-India|OGL|KOGL|AIP|Attribution only|Quirinale|La Moncloa|Communism in Romania|GWOIA|No known copyright)/;

test('every photo whose licence asks for attribution gets a licence link and a source link', () => {
  let count = 0;
  for (const year of readdirSync('media').filter((d) => /^\d{4}$/.test(d))) {
    const doc = JSON.parse(readFileSync(`media/${year}/manifest.json`, 'utf8'));
    for (const [id, entry] of Object.entries(readManifest(doc, Number(year)))) {
      if (!NEEDS_LINK.test(entry.license ?? '')) continue;
      count += 1;
      assert.ok(licenceUrl(entry.license), `${id}: ${entry.license} has no URL`);
      assert.ok(entry.page, `${id}: no file page`);
      const image = imageFor({ id, media: [{ alt: 'x' }] }, { [id]: entry }, year);
      const tree = credit(image);
      assert.equal(anchors(tree).length, 2, id);
      assert.ok(textOf(tree).includes(entry.license), id);
    }
  }
  assert.ok(count > 0, 'the manifests hold CC BY-SA photos');
});
