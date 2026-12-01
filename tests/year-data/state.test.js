import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QUALITY, TOPICS } from '../../src/artifacts/copy.js';
import { applyEvent, initialYear } from '../../src/year-data/state.js';
import { QUALITY_ORDER, cardFor, daysOld, qualityOf } from '../../src/year-data/topic-file.js';
import { readIndex } from '../../src/year-data/year-index.js';
import { file } from './fake-net.js';

const index1985 = readIndex(file(1985, 'index'), 1985);
const topicEvent = (topic) => {
  const data = file(1985, topic);
  return { type: 'topic', topic, data, card: cardFor(data) };
};
const run = (events) => events.reduce(applyEvent, initialYear(1985));
const states = (s) => Object.fromEntries(TOPICS.map((t) => [t, s.topics[t].state]));

test('before anything arrives, every pin is loading and the board is not yet interactive', () => {
  const s = initialYear(1985);
  assert.equal(s.status, 'loading');
  assert.equal(s.indexed, false);
  assert.ok(TOPICS.every((t) => s.topics[t].state === 'loading'));
});

test('the index marks gaps at once: a missing topic, the listed topics stay loading, no text about it', () => {
  const gap = { topic: 'news', status: 'missing', reason: 'loc: outside coverage' };
  const index = { ...index1985, topics: index1985.topics.filter((t) => t.topic !== 'news'), unavailable: [gap] };
  const s = run([{ type: 'index', index }]);
  assert.equal(s.indexed, true);
  assert.equal(s.status, 'loading');
  assert.equal(s.topics.news.state, 'missing');
  assert.equal(s.topics.news.reason, 'loc: outside coverage');
  assert.equal(s.topics.music.state, 'loading');
  assert.equal('notice' in s, false, 'gaps are state, never a message');
  // The newest topic date in the committed 1985 index, whatever was rebuilt last.
  assert.equal(s.generatedAt, file(1985, 'index').generatedAt);
});

test('each topic turns ready on its own, with its data age and quality', () => {
  const s = run([{ type: 'index', index: index1985 }, topicEvent('music')]);
  assert.equal(s.topics.music.state, 'ready');
  assert.equal(s.topics.movies.state, 'loading');
  const card = s.topics.music.card;
  assert.equal(card.count, 12);
  assert.equal(card.generatedAt, file(1985, 'music').generatedAt);
  assert.match(card.age, /^Gathered \d{1,2} [A-Z][a-z]{2} \d{4}$/);
  assert.ok(QUALITY_ORDER.includes(card.quality.level));
  assert.equal(card.quality.label, QUALITY[card.quality.level] ?? null);
});

test('all listed topics ready with a gap is partial; a failed topic file is failed with its kind', () => {
  const listed = index1985.topics.map((t) => t.topic);
  const s = run([{ type: 'index', index: index1985 }, ...listed.slice(1).map(topicEvent),
    { type: 'topic-failed', topic: listed[0], kind: 'timeout' }]);
  assert.equal(s.status, 'partial');
  assert.equal(s.topics[listed[0]].state, 'failed');
  assert.equal(s.topics[listed[0]].kind, 'timeout');
});

test('a year with every topic is ready', () => {
  const index = { ...index1985, topics: TOPICS.map((topic) => ({ topic })), unavailable: [] };
  const s = run([{ type: 'index', index }, ...TOPICS.map((topic) => ({ type: 'topic', topic, card: { count: 1 } }))]);
  assert.equal(s.status, 'ready');
});

test('a year where nothing exists is missing; one where the index failed is failed', () => {
  const empty = readIndex({ year: 1985, topics: [], unavailable: [] }, 1985);
  const s = run([{ type: 'index', index: empty }]);
  assert.equal(s.status, 'missing');
  assert.deepEqual(new Set(Object.values(states(s))), new Set(['missing']));
  const f = run([{ type: 'index-failed', kind: 'offline' }]);
  assert.equal(f.status, 'failed');
  assert.equal(f.indexed, true, 'the board is still usable');
  assert.equal(f.topics.music.kind, 'offline');
});

test('an update merges in place: untouched topics keep their objects', () => {
  const before = run([{ type: 'index', index: index1985 }, topicEvent('music')]);
  const after = applyEvent(before, topicEvent('movies'));
  assert.equal(after.topics.music, before.topics.music);
  assert.equal(after.topics.news, before.topics.news);
  assert.notEqual(after.topics.movies, before.topics.movies);
  assert.ok(after.revision > before.revision);
  assert.equal(applyEvent(after, { type: 'unknown' }), after);
});

test('quality is the weakest real level; sample only when nothing is real', () => {
  const partial = qualityOf([{ quality: 'verified' }, { quality: 'partial' }, { quality: 'sample' }]);
  assert.equal(partial.level, 'partial', 'partial still ranks');
  assert.equal(partial.label, null, 'but has no label to show');
  assert.equal(qualityOf([{ quality: 'verified' }, { quality: 'single-source' }]).level, 'single-source');
  assert.equal(qualityOf([{ quality: 'sample' }]).level, 'sample');
  assert.equal(qualityOf([]).level, null);
  assert.equal(cardFor({ artifacts: [], generatedAt: 5 }).age, null);
  assert.equal(daysOld('2026-10-30T00:00:00Z', Date.parse('2026-11-01T12:00:00Z')), 2);
  assert.equal(daysOld('nope'), null);
});

test('the index keeps only known topics with the file name the build writes', () => {
  const parsed = readIndex({
    year: 1985,
    topics: [
      { topic: 'music', file: 'music.json', contentVersion: 'abc123', generatedAt: 'x', count: 2 },
      { topic: 'movies', file: '../../secret.json' },
      { topic: 'gossip', file: 'gossip.json' },
      { topic: 'music', file: 'music.json' },
    ],
    unavailable: [{ topic: 'mystery', status: 'failed', reason: 'r'.repeat(500) }, { topic: 'news', status: 'weird' }, { topic: 'space', status: 'failed' }],
  }, 1985);
  assert.deepEqual(parsed.topics.map((t) => t.topic), ['music']);
  assert.equal(parsed.topics[0].version, 'abc123');
  const gaps = Object.fromEntries(parsed.unavailable.map((u) => [u.topic, u.status]));
  assert.equal(gaps.mystery, 'failed');
  assert.equal(gaps.movies, 'missing', 'a bad row leaves the topic honestly missing');
  assert.equal(gaps.space, undefined, 'the retired topic is not a topic');
  assert.equal(parsed.unavailable.find((u) => u.topic === 'mystery').reason.length, 120);
  assert.equal(readIndex({ ...file(1985, 'index') }, 1986), null);
  assert.equal(readIndex(null, 1985), null);
});

test('the index images flag reaches the year state; anything but a boolean is unknown', () => {
  assert.equal(readIndex({ year: 1950, topics: [] }, 1950).images, null);
  assert.equal(readIndex({ year: 1950, topics: [], images: 'no' }, 1950).images, null);
  assert.equal(initialYear(1950).images, null);
  const index = readIndex({ year: 1950, topics: [], images: false }, 1950);
  assert.equal(applyEvent(initialYear(1950), { type: 'index', index }).images, false);
  assert.equal(run([{ type: 'index', index: index1985 }]).images, true, 'data/1985 has mirrored images');
});
