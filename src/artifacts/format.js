// Pure text helpers for the artifact panel: headings, dates, places,
// quality and links. No DOM, so each rule is unit-tested.
import { COPY, PINS, QUALITY } from './copy.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function headingFor(topic, year) {
  const title = PINS[topic].title;
  return title.includes('{year}') ? title.replace('{year}', String(year)) : `${title} · ${year}`;
}

// '1985' → '1985', '1985-07' → 'July 1985', '1985-07-08' → '8 July 1985'.
export function formatDate(date) {
  const m = typeof date === 'string' && /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(date);
  if (!m) return null;
  const [, year, month, day] = m;
  if (!month) return year;
  const name = MONTHS[Number(month) - 1];
  if (!name) return null;
  if (!day) return `${name} ${year}`;
  const d = Number(day);
  if (d < 1 || d > 31) return null;
  return `${d} ${name} ${year}`;
}

let regions = null;
export function countryName(code) {
  if (typeof code !== 'string' || !code) return null;
  try {
    regions ??= new Intl.DisplayNames(['en'], { type: 'region' });
    return regions.of(code) ?? code;
  } catch {
    return code;
  }
}

// The meta line's parts, in order, leaving out what the data lacks.
export function metaParts(artifact) {
  const parts = [];
  const when = formatDate(artifact.date);
  if (when) parts.push({ kind: 'date', text: when });
  const where = countryName(artifact.country);
  if (where) parts.push({ kind: 'country', text: where });
  // Sample data is named once, by the banner above the list. `partial` has
  // no label (copy.js), so it shows nothing.
  if (QUALITY[artifact.quality] && !isSample(artifact)) parts.push({ kind: 'quality', text: QUALITY[artifact.quality] });
  if (isMystery(artifact)) parts.push({ kind: 'note', text: COPY.mysteryNote });
  return parts;
}

export function isSample(artifact) {
  return artifact?.quality === 'sample';
}

// A mystery or UFO card: told as reported, never as fact.
export function isMystery(artifact) {
  return artifact?.category === 'mystery';
}

// The mystery card's look: a reported UFO sighting, or another unexplained case.
export const mysteryKind = (artifact) => (artifact?.kind === 'ufo' ? 'ufo' : 'mystery');

// A sample artifact's "Note" fact only repeats the banner, so it is left out.
export function visibleFacts(artifact) {
  const list = artifact.facts ?? [];
  return isSample(artifact) ? list.filter((f) => f.label !== 'Note') : list;
}

// "Publisher: Title", or the title alone when it already starts with the
// publisher's name ("Dial-a-Year sample data", not "Dial-a-Year: Dial-a-Year …").
export function sourceLabel({ publisher, title }) {
  if (!publisher || !title) return title || publisher || '';
  return title.toLowerCase().startsWith(publisher.toLowerCase()) ? title : `${publisher}: ${title}`;
}

// A sample source's rights line ("sample") repeats the banner too.
export function sourceRights(source, artifact) {
  return isSample(artifact) ? null : source.rights || null;
}

// Only absolute http(s) URLs may become an href. The schema checks this
// too; the panel checks again because the data comes from third parties.
export function safeHref(url) {
  if (typeof url !== 'string') return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
  } catch {
    return null;
  }
}

export function dataAge(generatedAt) {
  const d = new Date(generatedAt);
  if (Number.isNaN(d.getTime())) return null;
  return `Gathered ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].slice(0, 3)} ${d.getUTCFullYear()}`;
}

// Short dates for object fronts: '10 Oct 1985', 'Mar 1985', '1985'.
export function shortDate(date) {
  const long = formatDate(date);
  if (!long) return null;
  return long.replace(/\b([A-Z][a-z]{2})[a-z]+\b/, '$1');
}

// Sample titles carry a 'Sample film: “…”' prefix; the stamp names samples
// once, so the front shows the made-up name alone.
export function displayTitle(artifact) {
  if (!isSample(artifact)) return artifact.title;
  return artifact.title.replace(/^Sample [a-z ]+:\s*/i, '').replace(/[“”"]/g, '');
}

// At most `max` words; the full text is on the back.
export function clampWords(text, max) {
  const words = String(text).trim().split(/\s+/);
  return words.length <= max ? words.join(' ') : `${words.slice(0, max).join(' ')}…`;
}

export const factValue = (artifact, label) => artifact.facts?.find((f) => f.label === label)?.value ?? null;

// 'Brothers in Arms — Dire Straits' → { record, artist }.
export function splitRecord(artifact) {
  const [record, ...rest] = displayTitle(artifact).split(' — ');
  return { record, artist: rest.join(' — ') || factValue(artifact, 'Artist') };
}

// 'A dozen eggs: $0.80' → { item, price }; '$1 in 1985 = $2.92 in 2024'
// → { item: '$1 in 1985', price: '$2.92', note: 'in 2024' }. Anything else
// keeps its title as the item, with no price.
export function receiptLine(artifact) {
  const title = displayTitle(artifact);
  let m = /^(.+?):\s*(\$[\d.,]+)$/.exec(title);
  if (m) return { item: m[1], price: m[2], note: null };
  m = /^(.+?)\s*=\s*(\$[\d.,]+)\s*(.*)$/.exec(title);
  if (m) return { item: m[1], price: m[2], note: m[3] || null };
  return { item: title, price: null, note: null };
}

// People: '† 16 Jul 1985' when the date is the death date.
export function personDate(artifact) {
  const when = shortDate(artifact.date);
  if (!when) return null;
  return factValue(artifact, 'Died') === artifact.date ? `† ${when}` : when;
}

// 'German writer (1917–1985)' → 'German writer'.
export function personLine(artifact) {
  const known = factValue(artifact, 'Known as');
  return known ? clampWords(known.replace(/\s*\([^)]*\)\s*$/, ''), 8) : null;
}

// A person's monogram for a photo box with no picture: 'Nikola Tesla' →
// 'NT', 'Martin Luther King Jr.' → 'MK', 'Pelé' → 'P'. Particles, suffixes
// and anything in brackets are skipped.
const NOT_A_NAME = /^(?:jr|sr|ii|iii|iv|von|van|der|de|da|del|di|la|le|du|bin|al|the|of|and|&)\.?$/i;
export function initials(name) {
  const words = String(name ?? '').replace(/\([^)]*\)/g, ' ').split(/[\s,]+/)
    .map((w) => w.replace(/^[^\p{L}]+/u, '')).filter((w) => w && !NOT_A_NAME.test(w));
  if (!words.length) return '';
  const first = (w) => [...w][0].toLocaleUpperCase('en');
  return words.length === 1 ? first(words[0]) : `${first(words[0])}${first(words.at(-1))}`;
}
