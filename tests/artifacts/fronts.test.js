import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { KIND, front, kindOf } from '../../src/artifacts/fronts.js';
import { referenceNote } from '../../src/artifacts/reference.js';
import { byClass, findAll, textOf } from '../../src/artifacts/tree.js';

// Year folders only, and topic files only: a checkout can hold stray files
// such as macOS .DS_Store.
const years = readdirSync('data').filter((d) => /^\d{4}$/.test(d));
const topicFiles = years.flatMap((year) => readdirSync(`data/${year}`)
  .filter((f) => f.endsWith('.json') && f !== 'index.json')
  .map((f) => JSON.parse(readFileSync(`data/${year}/${f}`, 'utf8'))));

const words = (tree) => textOf(tree).split(/\s+/).filter((w) => /\w/.test(w)).length;
const image = { src: '/media/1985/x.jpg', alt: 'A face' };

test('every artifact in data/ gets a front of at most 25 words, hero or not', () => {
  let checked = 0;
  for (const doc of topicFiles) {
    for (const artifact of doc.artifacts) {
      for (const hero of [false, true]) {
        for (const img of [null, image]) {
          const tree = front(doc.topic, artifact, { hero, image: img });
          assert.ok(words(tree) <= 25, `${doc.year}/${doc.topic}/${artifact.id} hero=${hero}: ${words(tree)} words`);
        }
      }
      checked += 1;
    }
  }
  assert.ok(checked > 100, `checked ${checked} artifacts`);
});

test('sample fronts never repeat "Sample": the stamp names it once', () => {
  for (const doc of topicFiles) {
    for (const artifact of doc.artifacts.filter((a) => a.quality === 'sample')) {
      assert.doesNotMatch(textOf(front(doc.topic, artifact, { hero: true })), /sample/i, artifact.id);
    }
  }
});

test('each topic has its own object; events without a photo are telegrams', () => {
  assert.deepEqual(KIND, {
    people: 'polaroid', music: 'sleeve', events: 'postcard', movies: 'vhs', prices: 'receipt', news: 'clipping', mystery: 'casefile',
  });
  assert.equal(kindOf('events', null), 'telegram');
  assert.equal(kindOf('events', image), 'postcard');
  assert.equal(kindOf('people', null), 'polaroid');
  assert.equal(kindOf('mystery', null, { kind: 'ufo' }), 'sighting');
  assert.equal(kindOf('mystery', null, { kind: 'mystery' }), 'casefile');
});

const mysteries = topicFiles.filter((d) => d.topic === 'mystery').flatMap((d) => d.artifacts);

test('mystery: a reported sighting is a photo frame stamped "Reported sighting", told as reported', () => {
  const ufo = mysteries.find((a) => a.kind === 'ufo' && a.facts.some((f) => f.label === 'Where'));
  assert.ok(ufo, 'the committed data has a sighting with a place');
  const hero = front('mystery', ufo, { hero: true });
  assert.equal(textOf(findAll(hero, byClass('mystery-stamp'))[0]), 'Reported sighting');
  assert.equal(findAll(hero, byClass('ufo-art')).length, 1, 'no picture: the drawn night sky');
  assert.equal(findAll(hero, ([tag]) => tag === 'h3').length, 1);
  assert.equal(findAll(front('mystery', ufo, { hero: true, image }), ([tag]) => tag === 'img').length, 1);
});

test('mystery: an unexplained case is a case file stamped "Unexplained"', () => {
  const tree = front('mystery', mysteries.find((a) => a.kind === 'mystery'));
  assert.equal(textOf(findAll(tree, byClass('mystery-stamp'))[0]), 'Unexplained');
  assert.equal(findAll(tree, byClass('case-art')).length, 1);
  assert.equal(findAll(tree, byClass('casefile-tab'))[0][1]['aria-hidden'], 'true');
});

test('movies: the horror pick is stamped on its sleeve, and only it', () => {
  const films = topicFiles.filter((d) => d.topic === 'movies').flatMap((d) => d.artifacts);
  const pick = films.find((a) => a.horror);
  assert.ok(pick, 'the committed data has a horror pick');
  assert.equal(textOf(findAll(front('movies', pick, { hero: true }), byClass('horror-stamp'))[0]), 'Horror pick');
  assert.equal(findAll(front('movies', films.find((a) => !a.horror)), byClass('horror-stamp')).length, 0);
});

const person = {
  id: 'wd-q24829', title: 'Orson Welles', quality: 'verified', date: '1985-10-10',
  facts: [{ label: 'Died', value: '1985-10-10' }, { label: 'Known as', value: 'American actor and filmmaker (1915–1985)' }],
  media: [{ url: 'https://upload.wikimedia.org/x.jpg', alt: 'Orson Welles' }],
};

test('polaroid: photo, name, death date and (hero) one line', () => {
  const hero = front('people', person, { hero: true, image });
  assert.equal(findAll(hero, ([tag]) => tag === 'img')[0][1].src, '/media/1985/x.jpg');
  assert.equal(findAll(hero, ([tag]) => tag === 'img')[0][1].loading, 'eager');
  assert.equal(findAll(hero, ([tag]) => tag === 'h3').length, 1, 'the hero title is the h3');
  assert.match(textOf(hero), /Orson Welles † 10 Oct 1985 American actor and filmmaker$/);
  const cell = front('people', person, { image });
  assert.equal(findAll(cell, ([tag]) => tag === 'h3').length, 0);
  assert.doesNotMatch(textOf(cell), /filmmaker/, 'collage fronts drop the one line');
});

test('a missing photo is the no-photo print with a monogram, never a black box, and adds no words', () => {
  const tree = front('people', person, { hero: true, image: null });
  const lost = findAll(tree, byClass('no-photo'));
  assert.equal(lost.length, 1);
  assert.equal(textOf(lost[0]), '', 'the monogram is drawn by CSS from data-initials');
  assert.equal(lost[0][1]['aria-hidden'], 'true');
  assert.equal(findAll(lost, byClass('no-photo__mark'))[0][1]['data-initials'], 'OW');
  assert.equal(findAll(tree, ([tag]) => tag === 'img').length, 0);
});

test('record sleeve: record and artist split, generated art from the id, type on the hero', () => {
  const record = {
    id: 'mb-1', title: 'Brothers in Arms — Dire Straits', quality: 'partial', date: '1985-05',
    facts: [{ label: 'Type', value: 'Album' }],
  };
  const tree = front('music', record, { hero: true });
  assert.match(textOf(tree), /^Brothers in Arms Dire Straits May 1985 Album$/);
  const [art] = findAll(tree, byClass('sleeve-art'));
  assert.match(art[1].className, /art-(sunburst|stripes|halftone|grid|moon)/);
  assert.ok(art[1].vars['--ink'] && art[1].vars['--ground']);
  assert.deepEqual(front('music', record, { hero: true }), tree, 'the same id always gets the same sleeve');
});

test('receipt: item and price from the title; the 2024 value on the hero', () => {
  const eggs = {
    id: 'bls-eggs', title: 'A dozen eggs: $0.80', quality: 'single-source', date: '1985',
    facts: [{ label: 'In 2024 dollars (CPI)', value: '$2.34' }],
  };
  assert.match(textOf(front('prices', eggs, { hero: true })), /A dozen eggs \$0\.80 \$2\.34 in 2024 money/);
  const cpi = { id: 'bls-cpi', title: '$1 in 1985 = $2.92 in 2024', quality: 'single-source', date: '1985' };
  assert.match(textOf(front('prices', cpi, { hero: true })), /\$1 in 1985 \$2\.92 in 2024$/);
});

test('receipt: a partial reference year reads 2026* on the hero, and only there', () => {
  const reference = referenceNote({ year: 2026, through: '2026-09', months: 9 });
  const cpi = { id: 'bls-cpi', title: '$1 in 1985 = $3.09 in 2026', quality: 'single-source', date: '1985' };
  assert.match(textOf(front('prices', cpi, { hero: true, reference })), /\$1 in 1985 \$3\.09 in 2026\*$/);
  const eggs = { id: 'bls-eggs', title: 'A dozen eggs: $0.80', quality: 'single-source', date: '1985', facts: [{ label: 'In 2026 dollars (CPI)', value: '$2.48' }] };
  assert.match(textOf(front('prices', eggs, { hero: true, reference })), /\$2\.48 in 2026\* money$/);
  assert.doesNotMatch(textOf(front('prices', cpi, { hero: true, reference: null })), /\*/);
  assert.doesNotMatch(textOf(front('prices', cpi, { reference })), /2026/, 'a collage receipt shows item and price only');
});

test('telegram ends in STOP; postcard shows the photo with a postmark', () => {
  const event = { id: 'wp-1', title: 'Live Aid concerts raise over £50 million.', quality: 'verified', date: '1985-07-13' };
  assert.match(textOf(front('events', event)), /^TELEGRAM 13 Jul 1985 Live Aid concerts raise over £50 million STOP$/);
  const card = front('events', event, { image });
  assert.equal(findAll(card, byClass('postmark')).length, 1);
  assert.equal(findAll(card, ([tag]) => tag === 'img').length, 1);
});
