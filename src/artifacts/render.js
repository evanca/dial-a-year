// The hero's back: everything the front leaves
// out. Pure trees (see tree.js); every link passes safeHref first, and a
// part whose field is absent is left out.
import { COPY, QUALITY } from './copy.js';
import { countryName, dataAge, formatDate, isMystery, isSample, safeHref } from './format.js';
import { licenceUrl } from './licences.js';

// An external link: new tab, no opener, a visible arrow, a hidden note.
export function link(text, url, className = 'artifact-link') {
  const href = safeHref(url);
  if (!href) return ['span', {}, text];
  return ['a', { href, target: '_blank', rel: 'noopener noreferrer', className },
    text, ['span', { 'aria-hidden': 'true' }, ' ↗'], ['span', { className: 'visually-hidden' }, ` ${COPY.newTab}`]];
}

// "Photo: author · Licence", with the licence name as a link to its deed
// when the name is in the allowlist (licences.js); otherwise plain text.
// "Photo: author" links to the image's file page (its source) when the
// manifest has one: some licences ask for the source URL (GODL-India).
export function credit({ credit: text, license, page }) {
  const url = licenceUrl(license);
  const source = (words) => (page && safeHref(page) ? link(words, page) : words);
  if (!url) return ['p', { className: 'back-credit' }, source(text)];
  const tail = ` · ${license}`;
  const who = text.endsWith(tail) ? text.slice(0, -tail.length) : text;
  return ['p', { className: 'back-credit' }, source(who), ' · ', link(license, url)];
}

// 'Reported' is the mystery card's date, already in the meta line.
const HIDDEN_FACTS = new Set(['Note', 'Date', 'Known as', 'Reported']);
const DATE_FACTS = new Set(['Died', 'Released']);

// `image` is the mirrored image with its credit; `preview` builds the audio
// control for a clip (a DOM node with listeners, owned by panel.js).
export function back(artifact, { image = null, generatedAt, preview } = {}) {
  const sample = isSample(artifact);
  const facts = (artifact.facts ?? []).filter((f) => !HIDDEN_FACTS.has(f.label));
  const source = artifact.sources?.[0];
  const where = [formatDate(artifact.date), countryName(artifact.country)].filter(Boolean).join(' · ');
  const age = dataAge(generatedAt);
  return [
    where && ['p', { className: 'back-meta' }, where],
    !sample && QUALITY[artifact.quality] && ['p', { className: 'back-quality' }, QUALITY[artifact.quality]],
    !sample && artifact.summary && artifact.summary !== artifact.title && ['p', { className: 'back-summary' }, artifact.summary],
    facts.length > 0 && ['dl', { className: 'back-facts' },
      facts.map((f) => [['dt', {}, f.label], ['dd', {}, DATE_FACTS.has(f.label) ? formatDate(f.value) ?? String(f.value) : String(f.value)]])],
    isMystery(artifact) && ['p', { className: 'back-note' }, COPY.mysteryNote],
    artifact.audio && preview?.(artifact.audio),
    image?.credit && credit(image),
    ['p', { className: 'back-links' },
      safeHref(artifact.externalUrl) && link(COPY.more, artifact.externalUrl),
      !sample && source && safeHref(source.url) && link(source.publisher ?? source.title, source.url)],
    age && ['p', { className: 'back-age' }, age],
  ].filter(Boolean);
}
