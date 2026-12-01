// Pure summaries for one topic file (data/{year}/{topic}.json), checked
// first by read-topic.js. Shared by the panel's loader and the year worker,
// so every pin shows its data age and quality the same way.
import { QUALITY } from '../artifacts/copy.js';
import { dataAge } from '../artifacts/format.js';

// Strongest first. A pin's level is the weakest real one it holds, so a card
// never claims more certainty than its least certain artifact. `partial`
// counts here but has no label (copy.js), so the player never sees it.
export const QUALITY_ORDER = ['verified', 'single-source', 'partial', 'sample'];

export function qualityOf(artifacts) {
  const counts = {};
  for (const a of artifacts) if (QUALITY_ORDER.includes(a?.quality)) counts[a.quality] = (counts[a.quality] ?? 0) + 1;
  const real = QUALITY_ORDER.filter((q) => q !== 'sample' && counts[q]);
  const level = real.at(-1) ?? (counts.sample ? 'sample' : null);
  return { level, label: QUALITY[level] ?? null, counts };
}

// What a pin shows about its topic: how much, how old, how sure.
export function cardFor(data) {
  const generatedAt = typeof data.generatedAt === 'string' ? data.generatedAt : null;
  return {
    count: data.artifacts.length,
    generatedAt,
    age: generatedAt ? dataAge(generatedAt) : null,
    quality: qualityOf(data.artifacts),
  };
}

// Whole days between `generatedAt` and `now`, or null when the date is bad.
export function daysOld(generatedAt, now = Date.now()) {
  const t = Date.parse(generatedAt);
  return Number.isNaN(t) ? null : Math.max(0, Math.floor((now - t) / 86_400_000));
}
