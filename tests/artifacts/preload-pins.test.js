import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planPinPictures, preloadPinPictures, MAX_PINS_PICTURES } from '../../src/artifacts/preload-pins.js';
import { createPinPictures } from '../../src/scene/pin-pictures.js';

const COVER = 'https://i.scdn.co/image/' + '0123456789abcdef0123456789abcdef01234567';
const TRACK = '0123456789ABCDEFGHIJkl';
const POSTER = 'https://image.tmdb.org/t/p/w500/abcdefghijABCDEF123456.jpg';
const music = { id: 'mu1', category: 'music', coverUrl: COVER, spotifyTrackId: TRACK, media: [{ alt: '' }] };
const movie = { id: 'm1', category: 'movies', media: [{ url: POSTER, alt: 'Film' }] };
const person = (i) => ({ id: `p${i}`, category: 'people', media: [{ alt: '' }] });
const items = Object.fromEntries([0, 1, 2, 3, 4].map((i) => [`p${i}`, { file: `p${i}.jpg` }]).concat([['mu1', { file: 'mu1.jpg' }]]));

test('plans the music cover (not its photo), the movie poster, the people hero and two peeks', () => {
  const files = { music: { artifacts: [music] }, movies: { artifacts: [movie] }, people: { artifacts: [0, 1, 2, 3].map(person) } };
  assert.deepEqual(planPinPictures(files, items, 1985), [
    { src: COVER, cover: true },
    { src: POSTER, cover: false },
    { src: '/media/1985/p0.jpg', cover: false },
    { src: '/media/1985/p1.jpg', cover: false },
    { src: '/media/1985/p2.jpg', cover: false },
  ]);
});

test('plans nothing for a topic with no picture, and caps the total', () => {
  assert.deepEqual(planPinPictures({ events: { artifacts: [{ id: 'e1', category: 'events' }] } }, {}, 1985), []);
  const many = Object.fromEntries(['music', 'movies', 'people'].map((t) => [t, { artifacts: [0, 1, 2].map(person) }]));
  assert.equal(planPinPictures(many, items, 1985, 2).length, 2);
  assert.ok(MAX_PINS_PICTURES > 0);
});

// A data layer with one index and files that arrive when told to.
function fakeData(year, files) {
  const listeners = new Set();
  const data = {
    state: { year, indexed: false, images: true },
    subscribe: (fn) => (listeners.add(fn), () => listeners.delete(fn)),
    loader: async (_y, topic) => { if (!files[topic]) throw new Error('missing'); return files[topic]; },
  };
  data.index = () => { data.state = { year, indexed: true, images: true }; listeners.forEach((fn) => fn(data.state)); };
  return data;
}
const tick = () => new Promise((resolve) => setImmediate(resolve));
function fakeImg() {
  const made = [];
  const Img = class { constructor() { this.complete = false; made.push(this); } };
  return { Img, made };
}

test('loads each picture once, as the files arrive, with the cover referrer policy', async () => {
  const data = fakeData(1985, { music: { artifacts: [music] }, movies: { artifacts: [movie] } });
  const { Img, made } = fakeImg();
  preloadPinPictures({ year: 1985, data, media: async () => items, saveData: false, Img });
  await tick();
  assert.equal(made.length, 0, 'nothing before the index');
  data.index();
  await tick(); await tick();
  assert.deepEqual(made.map((i) => i.src), [COVER, POSTER]);
  assert.equal(made[0].referrerPolicy, 'no-referrer');
  assert.equal(made[1].referrerPolicy, undefined);
});

test('does nothing under Save-Data', async () => {
  const data = fakeData(1985, { music: { artifacts: [music] } });
  data.index();
  const { Img, made } = fakeImg();
  preloadPinPictures({ year: 1985, data, media: async () => items, saveData: true, Img });
  await tick(); await tick();
  assert.equal(made.length, 0);
});

test('cancel stops what has not started and drops loads in flight', async () => {
  const data = fakeData(1985, { music: { artifacts: [music] }, movies: { artifacts: [movie] } });
  data.index();
  const { Img, made } = fakeImg();
  let release;
  const media = () => new Promise((resolve) => (release = () => resolve(items)));
  const { cancel } = preloadPinPictures({ year: 1985, data, media, saveData: false, Img });
  await tick();
  cancel();
  release();
  await tick(); await tick();
  assert.equal(made.length, 0, 'cancelled before the manifest came in');

  const second = fakeImg();
  const run = preloadPinPictures({ year: 1985, data, media: async () => items, saveData: false, Img: second.Img });
  await tick(); await tick();
  assert.equal(second.made.length, 2);
  run.cancel();
  assert.deepEqual(second.made.map((i) => i.src), ['', '']);
});

test('a failed index or manifest never throws', async () => {
  const data = fakeData(1985, {});
  data.index();
  const { Img, made } = fakeImg();
  preloadPinPictures({ year: 1985, data, media: async () => { throw new Error('x'); }, saveData: false, Img });
  await tick(); await tick();
  assert.equal(made.length, 0);
});

test('one preload per year: same year keeps it, another year cancels it', () => {
  const calls = [];
  const pictures = createPinPictures({ data: {}, media: () => {}, preload: ({ year }) => (calls.push(year), { cancel: () => calls.push(`cancel ${year}`) }) });
  pictures.start(1985); pictures.start(1985); pictures.start(1999);
  pictures.cancel(1985); // not the current year: no effect
  pictures.cancel(1999);
  assert.deepEqual(calls, [1985, 'cancel 1985', 1999, 'cancel 1999']);
});
