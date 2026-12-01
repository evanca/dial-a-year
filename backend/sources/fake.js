// Sample source: plausible but clearly fictional artifacts for any year, so the
// client and corkboard have data before the real APIs exist (real
// sources replace it one API at a time). Deterministic per year: the same year always gives the
// same artifacts, so rebuilt sample files do not change.
import { TOPICS } from '../schemas.js';

const NOUNS = ['Lantern', 'Static', 'Midnight', 'Hollow', 'Echo', 'Raven', 'Fog', 'Candle', 'Whisper', 'Cellar'];
const PLACES = ['US', 'GB', 'FR', 'DE', 'IT', 'JP', 'BR', 'CA'];
const KINDS = {
  music: 'song',
  news: 'headline',
  movies: 'film',
  events: 'event',
  prices: 'price',
  people: 'figure',
  mystery: 'mystery',
};

// mulberry32: a tiny seeded random generator.
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function artifact(year, topic, n, rand) {
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const month = String(1 + Math.floor(rand() * 12)).padStart(2, '0');
  const day = String(1 + Math.floor(rand() * 28)).padStart(2, '0');
  const name = `${pick(NOUNS)} ${pick(NOUNS)}`;
  const id = `sample-${year}-${topic}-${n}`;
  return {
    id,
    category: topic,
    title: `Sample ${KINDS[topic]}: “${name}”`,
    summary: `Sample data, not a real ${KINDS[topic]}. A made-up ${year} ${KINDS[topic]} for building the corkboard before real sources exist.`,
    quality: 'sample',
    date: `${year}-${month}-${day}`,
    country: pick(PLACES),
    facts: [{ label: 'Note', value: 'Fictional sample data' }],
    sources: [{
      title: 'Dial-a-Year sample data',
      url: `https://example.org/dial-a-year/sample/${year}/${topic}/${n}`,
      publisher: 'Dial-a-Year',
      rights: 'sample',
    }],
  };
}

export default {
  id: 'fake',
  topics: TOPICS,
  async fetchYear(year, { signal } = {}) {
    signal?.throwIfAborted();
    const rand = random(year);
    return TOPICS.flatMap((topic) => [1, 2, 3].map((n) => artifact(year, topic, n, rand)));
  },
};
