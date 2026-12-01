// Which dated items sit nearest a birth date. Pure: no DOM, no clock,
// no randomness. The caller passes only the birth year's own loaded artifacts.
import { dayDistance } from './date.js';

export const WINDOW_DAYS = 14;
export const MAX_ITEMS = 3;
const TOPICS = ['music', 'movies', 'events'];

// itemsByTopic: { music, movies, events } artifact arrays.
// Returns [{ artifact, topic, exact }], nearest first, at most MAX_ITEMS.
// Order: nearer, then earlier date, then music/movies/events, then file order.
export function selectDayCardItems(birthDate, itemsByTopic) {
  const candidates = [];
  TOPICS.forEach((topic, rank) => {
    (itemsByTopic?.[topic] ?? []).forEach((artifact, index) => {
      const date = artifact?.date;
      if (typeof date !== 'string' || date.length !== 10) return;
      const distance = dayDistance(date, birthDate);
      if (distance <= WINDOW_DAYS) candidates.push({ artifact, topic, rank, index, date, distance });
    });
  });
  candidates.sort((a, b) => a.distance - b.distance
    || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)
    || a.rank - b.rank
    || a.index - b.index);
  return candidates.slice(0, MAX_ITEMS).map(({ artifact, topic, distance }) => ({ artifact, topic, exact: distance === 0 }));
}
