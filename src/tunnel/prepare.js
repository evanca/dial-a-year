// What the tunnel flies, from the game's shared year-data layer:
// the call selects the year as soon as it
// connects, so the board later arrives on the same, already-made requests.
// Every wait has a deadline and nothing here rejects: whatever has not
// arrived becomes an abstract fragment.
//
// The media manifest is asked for only once the year's index has said
// whether it has images; `images: false` skips it (no expected 404). Only
// public-domain and CC0 images fly (fragment-data.js `flyable`).
import { fragmentSpecs } from './fragment-data.js';

const TOPICS = ['events', 'people', 'music', 'movies'];

const later = (ms, value, timers) => new Promise((resolve) => timers.setTimeout(() => resolve(value), ms));
const settle = (promise, ms, timers) => Promise.race([Promise.resolve(promise).catch(() => null), later(ms, null, timers)]);

// Resolves with the year's index flags once the index is known, or null
// at the deadline.
function indexed(data, year, ms, timers) {
  return settle(new Promise((resolve) => {
    const check = (state) => {
      if (state?.year !== year || !state.indexed) return false;
      off?.();
      resolve(state);
      return true;
    };
    let off = null;
    if (!check(data.state)) off = data.subscribe(check);
  }), ms, timers);
}

// Whether the board's data has settled, for the tunnel's hold: true
// once the year's index is in and every topic it lists has loaded, gone
// missing or failed. Read from the same year-data state the board draws,
// so it never fetches anything itself.
export const topicsSettled = (data, year) => () => {
  const state = data.state;
  return state?.year === year && state.indexed && state.status !== 'loading';
};

export async function prepareTunnel({ year, data, media, loadImage, base = '', deadline = 1500, timers = globalThis }) {
  if (data.year !== year) data.select(year);
  const files = {};
  const topics = Promise.all(TOPICS.map(async (topic) => {
    const file = await settle(data.loader(year, topic), deadline, timers);
    if (Array.isArray(file?.artifacts)) files[topic] = file.artifacts;
  }));
  const index = await indexed(data, year, deadline, timers);
  const items = index?.images === false ? {} : (await settle(media(year), deadline, timers)) ?? {};
  await topics;
  const specs = fragmentSpecs({ year, data: files, items });
  const images = new Map();
  await Promise.all(specs.filter((s) => s.src).map(async (s) => {
    const img = await settle(loadImage(`${base}${year}/${s.src}`), deadline, timers);
    if (img) images.set(s.src, img);
  }));
  return { specs, images, items };
}
