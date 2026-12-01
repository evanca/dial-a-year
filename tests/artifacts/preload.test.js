import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { preloadTopicImages } from '../../src/artifacts/preload.js';

// Track Image() calls; install before each test, clean up after.
let images = [];
function installFakeImage() {
  images = [];
  globalThis.Image = class FakeImage {
    constructor() { this.src = ''; this.referrerPolicy = ''; images.push(this); }
  };
}
function removeFakeImage() {
  delete globalThis.Image;
  images = [];
}

beforeEach(installFakeImage);
afterEach(removeFakeImage);

// Realistic artifact fixtures: include media so imageFor returns a manifest URL.
const artifacts = (count) => Array.from({ length: count }, (_, i) => ({
  id: `a${i}`, title: `A${i}`, category: 'people', media: [{ alt: '' }],
}));
const items = (count) => Object.fromEntries(Array.from({ length: count }, (_, i) => [`a${i}`, { file: `a${i}.jpg` }]));

// Valid fixture URLs matching the CSP patterns.
const TMDB_URL = 'https://image.tmdb.org/t/p/w500/abcdefghijABCDEF123456.jpg';
const SPOTIFY_URL = 'https://i.scdn.co/image/' + '0123456789abcdef0123456789abcdef01234567';
const SPOTIFY_ID = '0123456789ABCDEFGHIJkl'; // 22-char base62

test('preloads one Image per artifact that has a manifest entry', () => {
  preloadTopicImages(artifacts(3), items(3), 1999);
  assert.equal(images.length, 3);
  assert.equal(images[0].src, '/media/1999/a0.jpg');
  assert.equal(images[1].src, '/media/1999/a1.jpg');
  assert.equal(images[2].src, '/media/1999/a2.jpg');
});

test('preloads TMDB poster URL for a movies artifact (no manifest needed)', () => {
  const movie = { id: 'm1', category: 'movies', media: [{ url: TMDB_URL, alt: 'Film' }] };
  preloadTopicImages([movie], {}, 1999);
  assert.equal(images.length, 1);
  assert.equal(images[0].src, TMDB_URL);
});

test('preloads Spotify cover URL for a music artifact, with no-referrer policy', () => {
  const music = { id: 'mu1', category: 'music', coverUrl: SPOTIFY_URL, spotifyTrackId: SPOTIFY_ID };
  preloadTopicImages([music], {}, 1999);
  assert.equal(images.length, 1);
  assert.equal(images[0].src, SPOTIFY_URL);
  assert.equal(images[0].referrerPolicy, 'no-referrer');
});

test('music with Spotify cover skips imageFor (cover replaces manifest image)', () => {
  const music = { id: 'mu1', category: 'music', coverUrl: SPOTIFY_URL, spotifyTrackId: SPOTIFY_ID,
    media: [{ alt: '' }] };
  // Even if the manifest has an entry, the cover takes the slot and imageFor is skipped.
  preloadTopicImages([music], { mu1: { file: 'mu1.jpg' } }, 1999);
  assert.equal(images.length, 1);
  assert.equal(images[0].src, SPOTIFY_URL); // cover, not manifest
});

test('skips artifacts with no manifest entry and no CDN URL', () => {
  preloadTopicImages(artifacts(3), { a1: { file: 'a1.jpg' } }, 1999);
  assert.equal(images.length, 1);
  assert.equal(images[0].src, '/media/1999/a1.jpg');
});

test('skips movies artifact with invalid TMDB URL', () => {
  const movie = { id: 'm1', category: 'movies', media: [{ url: 'https://evil.example/poster.jpg', alt: '' }] };
  preloadTopicImages([movie], {}, 1999);
  assert.equal(images.length, 0);
});

test('caps at MAX_PER_CALL (20)', () => {
  preloadTopicImages(artifacts(30), items(30), 1999);
  assert.equal(images.length, 20);
});

test('respects a custom base path', () => {
  preloadTopicImages([{ id: 'x', category: 'people', media: [{ alt: '' }] }], { x: { file: 'x.jpg' } }, 1985, { base: '/m/' });
  assert.equal(images[0].src, '/m/1985/x.jpg');
});

test('no-op when items is null', () => {
  preloadTopicImages(artifacts(3), null, 1999);
  assert.equal(images.length, 0);
});

test('no-op when artifacts is not an array', () => {
  preloadTopicImages(null, items(3), 1999);
  preloadTopicImages(undefined, items(3), 1999);
  assert.equal(images.length, 0);
});

test('no-op when signal is already aborted', () => {
  const c = new AbortController();
  c.abort();
  preloadTopicImages(artifacts(3), items(3), 1999, { signal: c.signal });
  assert.equal(images.length, 0);
});

test('stops early when signal is aborted mid-loop', () => {
  const c = new AbortController();
  let count = 0;
  globalThis.Image = class FakeImage {
    constructor() { count++; images.push(this); this.referrerPolicy = ''; }
    set src(v) { this._src = v; if (count >= 2) c.abort(); }
    get src() { return this._src; }
  };
  preloadTopicImages(artifacts(5), items(5), 1999, { signal: c.signal });
  assert.ok(images.length <= 3, `expected ≤3 images, got ${images.length}`);
});

test('no-op when Image is not defined (SSR / Node without fake)', () => {
  removeFakeImage();
  assert.equal(typeof globalThis.Image, 'undefined');
  preloadTopicImages(artifacts(3), items(3), 1999); // must not throw
  assert.equal(images.length, 0);
});

test('no-op when navigator.connection.saveData is true', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { connection: { saveData: true } }, configurable: true });
  try {
    preloadTopicImages(artifacts(3), items(3), 1999);
    assert.equal(images.length, 0);
  } finally {
    if (original) Object.defineProperty(globalThis, 'navigator', original);
    else delete globalThis.navigator;
  }
});
