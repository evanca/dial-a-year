import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COPY, PINS } from '../../src/artifacts/copy.js';
import { byClass, findAll, textOf } from '../../src/artifacts/tree.js';
import { receiptName, sentence } from '../../src/board/face-parts.js';
import { faceFor, opens } from '../../src/board/faces.js';
import { OBJECTS } from '../../src/board/faces-state.js';
import { SKINS, decadeOf, skinFor } from '../../src/board/skin.js';
import { file } from '../year-data/fake-net.js';
import { manifest } from './setup.js';

const TOPICS = ['music', 'news', 'movies', 'events', 'prices', 'people', 'mystery'];
const ready = (card = {}) => ({ state: 'ready', kind: null, reason: null, card });
const has = (tree, name) => findAll(tree, byClass(name)).length > 0;

// 1940s–50s faded, 1960s–70s kodachrome, 1980s instant, 1990s
// mixtape, 2000s–2020s printout.
const expectedSkin = (y) => (y < 1960 ? 'faded' : y < 1980 ? 'kodachrome' : y < 1990 ? 'instant' : y < 2000 ? 'mixtape' : 'printout');

test('skins: each decade its own skin; the index theme first, else the decade, else instant', () => {
  for (let y = 1940; y <= 2025; y++) {
    assert.equal(skinFor(null, y), expectedSkin(y), String(y));
    assert.equal(skinFor(decadeOf(y), y), expectedSkin(y), String(y));
  }
  assert.equal(skinFor('1950s', 1985), 'faded', 'the index theme wins');
  assert.equal(skinFor('1980s', 1950), 'instant');
  assert.equal(skinFor('1960s', 1999), 'kodachrome');
  assert.equal(skinFor('1970s', 2010), 'kodachrome');
  assert.equal(skinFor('1990s', 1969), 'mixtape');
  for (const theme of ['2000s', '2010s', '2020s']) assert.equal(skinFor(theme, 1975), 'printout', theme);
  assert.equal(skinFor('roaring', 1950), 'faded', 'unknown theme: the decade');
  assert.equal(skinFor('toString', 1999), 'mixtape', 'only real themes count');
  assert.equal(skinFor(undefined, 'x'), 'instant', 'nothing known: instant');
  assert.equal(skinFor(null, 1930), 'instant', 'a decade with no skin: instant');
});

test('loading: the object shell with its teaser and hidden "Still arriving.", in every skin', () => {
  for (const skin of SKINS) {
    for (const topic of TOPICS) {
      const tree = faceFor(topic, skin, { state: 'loading' }, { year: 1985 });
      assert.ok(has(tree, OBJECTS[skin][topic]), `${skin} ${topic} keeps its object`);
      assert.ok(textOf(tree).includes(PINS[topic].sub), `${skin} ${topic} teaser`);
      assert.ok(textOf(tree).endsWith('Still arriving.'));
    }
  }
  assert.ok(opens({ state: 'loading' }) && opens(ready()));
  assert.ok(!opens({ state: 'missing' }) && !opens({ state: 'failed' }));
});

test('ready, 1985 instant: cassette, VHS, instant photo, pile and receipt from the real files', () => {
  const items = manifest(1985);
  const expect = { music: 'cassette', movies: 'vhs', events: 'instant', people: 'instant', prices: 'receipt' };
  for (const [topic, object] of Object.entries(expect)) {
    const tree = faceFor(topic, 'instant', ready(), { year: 1985, file: { data: file(1985, topic), items } });
    assert.ok(has(tree, object), topic);
    const visible = textOf(tree).replace('CORNER STORE', '').split(/\s+/).filter(Boolean);
    assert.ok(visible.length <= 22, `${topic}: ${visible.length} words`);
  }
  const receipt = textOf(faceFor('prices', 'instant', ready(), { year: 1985, file: { data: file(1985, 'prices'), items } }));
  // The reference is Jan–Sep 2026, so the year carries the footnote's asterisk.
  assert.match(receipt, /\$1 in 1985 = \$3\.09 in 2026\* Eggs, dozen \$0\.80 Bread, lb \$0\.55 Gas, gal \$1\.20 US city average/);
});

test('ready, 1950 faded: a 78 sleeve, a ticket, a telegram, a print and a shipping tag', () => {
  const expect = { music: 'sleeve78', movies: 'ticket', events: 'telegram', people: 'print', prices: 'shiptag' };
  for (const [topic, object] of Object.entries(expect)) {
    const tree = faceFor(topic, 'faded', ready(), { year: 1950, file: { data: file(1950, topic), items: {} } });
    assert.ok(has(tree, object), topic);
  }
  const tag = textOf(faceFor('prices', 'faded', ready(), { year: 1950, file: { data: file(1950, 'prices'), items: {} } }));
  // The last line shows on phone only, in place of the footnote.
  assert.equal(tag, '$1 in 1950 = $13.81 in 2026* US city average *Jan–Sep avg');
});

test('a face with no image uses its text-only form: events become the telegram', () => {
  const data = file(1985, 'events');
  const withImages = faceFor('events', 'instant', ready(), { year: 1985, file: { data, items: manifest(1985) } });
  const without = faceFor('events', 'instant', ready(), { year: 1985, file: { data, items: {} } });
  assert.ok(has(withImages, 'instant') || has(withImages, 'telegram'));
  assert.ok(has(without, 'telegram') && !has(without, 'instant__photo'));
  const people = faceFor('people', 'faded', ready(), { year: 1950, file: { data: file(1950, 'people'), items: {} } });
  assert.match(textOf(people), /^George Orwell/, 'a missing photo adds no words');
  const box = findAll(people, byClass('no-photo'));
  assert.equal(box.length, 1, 'a missing photo is the no-photo print, not a black box');
  assert.equal(findAll(box, byClass('no-photo__mark'))[0][1]['data-initials'], 'GO', 'with the monogram');
});

test('the telegram body is sentence case, not set in capitals', () => {
  const tree = faceFor('events', 'faded', ready(), { year: 1950, file: { data: file(1950, 'events'), items: {} } });
  const body = textOf(findAll(tree, byClass('telegram__body'))[0]);
  assert.match(body, /^A payment is first made by Diners Club card/);
  assert.notEqual(body, body.toUpperCase());
  assert.equal(sentence('the first race'), 'The first race');
  const css = readFileSync(new URL('../../src/board/objects-paper.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css.match(/\.telegram__body \{[^}]*\}/)[0], /uppercase/);
});

test('the hero matches the panel: the first artifact with a mirrored image', () => {
  const data = file(1985, 'people');
  const tree = faceFor('people', 'instant', ready(), { year: 1985, file: { data, items: manifest(1985) } });
  const first = data.artifacts.find((a) => manifest(1985)[a.id]);
  assert.match(textOf(tree), new RegExp(first.title));
  const imgs = findAll(tree, ([tag]) => tag === 'img');
  assert.ok(imgs.length >= 2 && imgs.length <= 3, 'the hero plus up to two under-photos');
  assert.ok(imgs.slice(0, -1).every(([, p]) => p.alt === ''), 'under-photos are decorative');
});

test('quality: the sample stamp on the face; partial shows nothing', () => {
  const tree = faceFor('movies', 'instant', ready({ quality: { level: 'sample' } }), { year: 1985, file: { data: file(1985, 'movies'), items: {} } });
  assert.ok(textOf(tree).includes(COPY.sample));
  const plain = faceFor('movies', 'instant', ready({ quality: { level: 'partial' } }), { year: 1985, file: { data: file(1985, 'movies'), items: {} } });
  assert.ok(!textOf(plain).includes(COPY.sample));
});

test('a ready topic whose file is not loaded yet keeps the loading face', () => {
  assert.ok(textOf(faceFor('music', 'instant', ready(), { year: 1985 })).includes(PINS.music.sub));
});

test('there is no gap face: any state but ready-with-a-file draws the loading shell', () => {
  for (const t of [{ state: 'missing' }, { state: 'failed', kind: null }, { state: 'failed', kind: 'timeout' }, null]) {
    const tree = faceFor('news', 'instant', t, { year: 1985 });
    assert.ok(has(tree, 'clipping') && textOf(tree).includes(PINS.news.sub));
    for (const name of ['empty', 'scrap', 'retry-row']) assert.ok(!has(tree, name), name);
  }
});

test('receipt names shorten the BLS items the way the mock shows them', () => {
  assert.equal(receiptName('A dozen eggs'), 'Eggs, dozen');
  assert.equal(receiptName('A pound of white bread'), 'Bread, lb');
  assert.equal(receiptName('A gallon of gas'), 'Gas, gal');
  assert.equal(receiptName('Rent'), 'Rent');
});
