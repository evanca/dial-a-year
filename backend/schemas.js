// The year-data topics and schemas:
// one file per topic per year, plus a per-year index.json.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { FIRST_YEAR, LAST_YEAR } from '../src/dial/year.js';

export { FIRST_YEAR, LAST_YEAR };
export const TOPICS = ['music', 'news', 'movies', 'events', 'prices', 'people', 'mystery'];
export const SCHEMA_VERSION = 1;

const load = (name) => JSON.parse(readFileSync(new URL(`./schema/${name}`, import.meta.url), 'utf8'));
export const topicSchema = load('topic.schema.json');
export const indexSchema = load('index.schema.json');

// A topic file's contentVersion: a short hash of its artifacts.
export const contentVersionOf = (artifacts) =>
  createHash('sha256').update(JSON.stringify(artifacts)).digest('hex').slice(0, 12);

export const themeFor = (year) => `${Math.floor(year / 10) * 10}s`;

export function isPlayableYear(year) {
  return Number.isInteger(year) && year >= FIRST_YEAR && year <= LAST_YEAR;
}
