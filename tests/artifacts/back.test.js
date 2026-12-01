import { test } from 'node:test';
import assert from 'node:assert/strict';
import { back, link } from '../../src/artifacts/render.js';
import { heroIndex, heroTree, placeholderTree } from '../../src/artifacts/stage.js';
import { findAll, textOf } from '../../src/artifacts/tree.js';

const real = {
  id: 'wd-q24829', category: 'people', title: 'Orson Welles', quality: 'verified', date: '1985-10-10', country: 'US',
  summary: 'An American actor and filmmaker.',
  facts: [{ label: 'Died', value: '1985-10-10' }, { label: 'Born', value: '1915' }, { label: 'Known as', value: 'actor' }],
  externalUrl: 'https://en.wikipedia.org/wiki/Orson_Welles',
  sources: [{ title: 'Wikidata Q24829', url: 'https://www.wikidata.org/wiki/Q24829', publisher: 'Wikidata' }],
  media: [{ url: 'https://upload.wikimedia.org/x.jpg', alt: 'Orson Welles' }],
};

test('the back holds date, place, quality, summary, facts, credit, links and data age', () => {
  const image = { src: '/media/1985/wd-q24829.jpg', alt: 'Orson Welles', credit: 'Photo: Carl Van Vechten · Public domain' };
  const text = textOf(back(real, { image, generatedAt: '2026-11-01T09:00:00Z' }));
  assert.match(text, /^10 October 1985 · United States Checked against two or more sources An American actor and filmmaker\./);
  assert.match(text, /Died 10 October 1985 Born 1915/);
  assert.doesNotMatch(text, /Known as/, 'already on the front');
  assert.match(text, /Photo: Carl Van Vechten · Public domain/);
  assert.match(text, /Read more ↗ \(opens in a new tab\) Wikidata ↗/);
  assert.match(text, /Gathered 1 Nov 2026$/);
});

test('a sample back has no summary, quality, Note fact or source link', () => {
  const sample = {
    id: 's-1', category: 'movies', title: 'Sample film: “Echo Static”', quality: 'sample', date: '1985-05-17',
    summary: 'Sample data, not a real film.', facts: [{ label: 'Note', value: 'Fictional sample data' }],
    sources: [{ title: 'Dial-a-Year sample data', url: 'https://example.org/s', publisher: 'Dial-a-Year' }],
  };
  const text = textOf(back(sample, {}));
  assert.equal(text, '17 May 1985');
});

test('links only for http(s); anything else is plain text', () => {
  assert.equal(link('x', 'javascript:alert(1)')[0], 'span');
  assert.equal(link('x', 'https://a.example/')[1].href, 'https://a.example/');
  assert.equal(link('x', 'https://a.example/')[1].rel, 'noopener noreferrer');
});

test('the hero is the first artifact with an image, else the first', () => {
  assert.equal(heroIndex([{}, { m: 1 }, { m: 1 }], (a) => a.m), 1);
  assert.equal(heroIndex([{}, {}], (a) => a.m), 0);
  // A mystery file lists its most famous case first; a picture never outranks it.
  const cases = [{ category: 'mystery' }, { category: 'mystery', m: 1 }];
  assert.equal(heroIndex(cases, (a) => a.m), 0);
});

test('the hero: front with an h3, back inert until flipped', () => {
  const tree = heroTree('people', real, { image: null, generatedAt: '2026-11-01T09:00:00Z' });
  const [back] = findAll(tree, ([, p]) => (p?.className ?? '').includes('obj-back'));
  assert.equal(back[1].inert, true);
  assert.equal(findAll(tree, ([tag]) => tag === 'h3').length, 1);
});

test('placeholders take the topic\'s object shape', () => {
  assert.match(placeholderTree('music', 0, true)[1].className, /obj-sleeve is-placeholder obj-hero/);
  assert.equal(placeholderTree('people', 2, false)[0], 'li');
});
