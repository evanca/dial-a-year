import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countryName, dataAge, formatDate, headingFor, metaParts, safeHref, sourceLabel, sourceRights, visibleFacts } from '../../src/artifacts/format.js';
import { COPY, PINS, TOPICS } from '../../src/artifacts/copy.js';

test('seven topics, each with a heading and a teaser', () => {
  assert.deepEqual(TOPICS, ['music', 'news', 'movies', 'events', 'prices', 'people', 'mystery']);
  for (const topic of TOPICS) assert.ok(PINS[topic].title && PINS[topic].sub, topic);
});

test('headings with {year} show as written; the others get · year', () => {
  assert.equal(headingFor('music', 1985), 'The Sound of 1985');
  assert.equal(headingFor('news', 1985), 'Headlines · 1985');
  assert.equal(headingFor('events', 1999), 'The World · 1999');
  assert.equal(headingFor('mystery', 1999), 'Unsolved mystery & UFOs · 1999');
});

test('dates show at the precision the data has', () => {
  assert.equal(formatDate('1985'), '1985');
  assert.equal(formatDate('1985-07'), 'July 1985');
  assert.equal(formatDate('1985-07-08'), '8 July 1985');
  assert.equal(formatDate('1985-13-40'), null);
  assert.equal(formatDate('nope'), null);
  assert.equal(formatDate(undefined), null);
});

test('country codes become English names; unknown codes stay as written', () => {
  assert.equal(countryName('US'), 'United States');
  assert.equal(countryName('JP'), 'Japan');
  assert.equal(countryName(undefined), null);
});

test('the meta line joins date, country and quality, and only what exists', () => {
  const full = { date: '1985-10-22', country: 'US', quality: 'single-source' };
  assert.deepEqual(metaParts(full, 'movies').map((p) => p.text), ['22 October 1985', 'United States', 'One source']);
  assert.deepEqual(metaParts({ quality: 'sample', date: '1985' }, 'movies').map((p) => p.text), ['1985']);
  assert.deepEqual(metaParts({ quality: 'verified' }, 'movies').map((p) => p.kind), ['quality']);
});

test('only mystery cards get the "as reported" note; partial shows no quality label', () => {
  const ufo = metaParts({ id: 'ufo-hessdalen-lights', category: 'mystery', kind: 'ufo', date: '1984-03', quality: 'partial' }, 'mystery');
  assert.deepEqual(ufo.map((p) => p.text), ['March 1984', COPY.mysteryNote]);
  const wow = metaParts({ id: 'mystery-wow-signal', category: 'mystery', kind: 'mystery', date: '1977-08-15', quality: 'single-source' }, 'mystery');
  assert.deepEqual(wow.map((p) => p.text), ['15 August 1977', 'One source', COPY.mysteryNote]);
  const film = metaParts({ id: 'tmdb-1', category: 'movies', date: '1955-06-20', quality: 'single-source' }, 'movies');
  assert.deepEqual(film.map((p) => p.text), ['20 June 1955', 'One source']);
  assert.equal(metaParts({ quality: 'verified' }, 'news')[0].text, 'Checked against two or more sources');
});

test('safeHref passes only http(s) URLs', () => {
  assert.equal(safeHref('https://example.org/a?b=1'), 'https://example.org/a?b=1');
  assert.equal(safeHref('http://example.org/'), 'http://example.org/');
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', '//evil.test', 'ftp://x.test', '', null, 42]) {
    assert.equal(safeHref(bad), null, String(bad));
  }
});

test('data age reads as Gathered {date}', () => {
  assert.equal(dataAge('2026-10-31T19:11:38.649Z'), 'Gathered 31 Oct 2026');
  assert.equal(dataAge('garbage'), null);
});

// Sample data is named once, by the banner (fix 2).
const SAMPLE = {
  quality: 'sample',
  facts: [{ label: 'Note', value: 'Fictional sample data' }, { label: 'Bread', value: '$0.55' }],
  sources: [{ title: 'Dial-a-Year sample data', publisher: 'Dial-a-Year', rights: 'sample' }],
};

test('a sample artifact drops its Note fact, its rights line and its quality label', () => {
  assert.deepEqual(visibleFacts(SAMPLE), [{ label: 'Bread', value: '$0.55' }]);
  assert.equal(sourceRights(SAMPLE.sources[0], SAMPLE), null);
  assert.ok(!metaParts(SAMPLE, 'prices').some((p) => p.kind === 'quality'));
});

test('a real artifact keeps every fact, its rights and its quality label', () => {
  const real = { ...SAMPLE, quality: 'single-source' };
  assert.equal(visibleFacts(real), real.facts);
  assert.equal(sourceRights({ rights: 'CC BY-SA 4.0' }, real), 'CC BY-SA 4.0');
  assert.equal(sourceRights({}, real), null);
  assert.equal(metaParts(real, 'prices').at(-1).text, 'One source');
  assert.deepEqual(visibleFacts({ quality: 'verified' }), []);
});

// The publisher is not doubled (fix 3).
test('the source line shows the title alone when it starts with the publisher', () => {
  assert.equal(sourceLabel({ publisher: 'Dial-a-Year', title: 'Dial-a-Year sample data' }), 'Dial-a-Year sample data');
  assert.equal(sourceLabel({ publisher: 'TMDB', title: 'tmdb discover 1985' }), 'tmdb discover 1985');
  assert.equal(sourceLabel({ publisher: 'Wikipedia', title: 'Live Aid' }), 'Wikipedia: Live Aid');
  assert.equal(sourceLabel({ publisher: 'Wikidata', title: 'Wikidata Q1067' }), 'Wikidata Q1067');
  assert.equal(sourceLabel({ title: 'Live Aid' }), 'Live Aid');
  assert.equal(sourceLabel({ publisher: 'MusicBrainz' }), 'MusicBrainz');
});
