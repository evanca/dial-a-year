// Warms the pictures the board's pins show first, while the tunnel plays, so
// the pins arrive WITH their pictures instead of a black square that fills in
// later (the Spotify cover on the music pin took 0.5 to 1.5 s). Same idea and
// same rules as preload.js (the topic panel): Image() into the browser
// cache, skipped under Save-Data, nothing new in the CSP (img-src already
// allows 'self' and https://i.scdn.co and the TMDB poster host).
//
// Only what a pin face draws: the hero's cover or photo, and the photos
// peeking out under a pile (heroOf, face-parts.js, the same rule the faces
// use, so nothing is missed and nothing phantom-fetched). Nothing waits for
// it: the board never reads this, and a failed or slow picture changes
// nothing (the face has its own fallback).
import { heroOf, peeks } from '../board/face-parts.js';
import { coverOf } from './cover.js';
import { TOPICS } from './copy.js';

// At most this many pictures per year: a hero per pin plus the peeks.
export const MAX_PINS_PICTURES = 14;

// The pictures the pins of one topic file draw: [{ src, cover }], the hero
// first. `file` is { artifacts }, `items` the year's media manifest.
export function planTopicPictures(file, items, year) {
  const hero = heroOf(file, items, year);
  if (!hero.artifact) return [];
  const cover = coverOf(hero.artifact);
  // A music hero shows its cover, never a mirrored photo (faces-*.js).
  const first = cover ? { src: cover.src, cover: true } : hero.image && { src: hero.image.src, cover: false };
  const rest = peeks(hero).filter(Boolean).map((image) => ({ src: image.src, cover: false }));
  return [first, ...rest].filter(Boolean);
}

// `files`: topic → { artifacts }. One list, no repeats, capped.
export function planPinPictures(files, items, year, max = MAX_PINS_PICTURES) {
  const seen = new Set();
  const out = [];
  for (const topic of TOPICS) {
    for (const pic of files[topic] ? planTopicPictures(files[topic], items, year) : []) {
      if (seen.has(pic.src) || out.length >= max) continue;
      seen.add(pic.src);
      out.push(pic);
    }
  }
  return out;
}

// Waits for the year's index (whether it has images), or the signal.
function indexOf(data, year, signal) {
  return new Promise((resolve, reject) => {
    const ready = (state) => state?.year === year && state.indexed;
    if (ready(data.state)) return resolve(data.state);
    const off = data.subscribe((state) => ready(state) && (off(), resolve(state)));
    signal.addEventListener('abort', () => (off(), reject(signal.reason)), { once: true });
  });
}

// Starts loading the pictures of `year`'s pins as the topic files arrive.
// Returns { cancel }. Cancelling stops what has not started and drops the
// loads still in flight; a failure of any kind is swallowed.
export function preloadPinPictures({ year, data, media, saveData = globalThis.navigator?.connection?.saveData, Img = globalThis.Image }) {
  const controller = new AbortController();
  const { signal } = controller;
  const started = [];
  const cancel = () => {
    controller.abort();
    for (const img of started) if (!img.complete) img.src = '';
  };
  if (saveData || !Img) return { cancel };

  const files = {};
  let items = {};
  const load = ({ src, cover }) => {
    if (signal.aborted) return;
    const img = new Img();
    img.decoding = 'async';
    if (cover) img.referrerPolicy = 'no-referrer'; // as the <img> in cover.js
    img.src = src;
    started.push(img);
  };
  const seen = new Set();
  const flush = () => {
    for (const pic of planPinPictures(files, items, year)) if (!seen.has(pic.src)) (seen.add(pic.src), load(pic));
  };

  indexOf(data, year, signal)
    .then(async (state) => {
      items = state.images === false ? {} : await media(year, { signal });
      flush(); // hero covers that have no photo need no manifest, but peeks do
      await Promise.all(TOPICS.map((topic) => data.loader(year, topic, { signal })
        .then((file) => {
          if (Array.isArray(file?.artifacts)) (files[topic] = file, flush());
        }, () => {})));
    })
    .catch(() => {}); // aborted, or no index: the pins load their own pictures
  return { cancel };
}
