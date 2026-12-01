// The prices reference year: a prices file's
// `reference` says which year its cards compare to and which months of it
// BLS had published. While that year is partial, every card marks the year
// "2026*" and one footnote at the bottom of the screen explains the
// asterisk. Pure: no DOM.
import { COPY } from './copy.js';

const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// { year, footnote, short } for a partial reference, else null (a full
// year, a file without one, or one whose fields disagree). `short` is the
// phone form at the foot of the board's prices face ('*Jan–Sep avg').
export function referenceNote(reference) {
  const m = /^(\d{4})-(\d{2})$/.exec(reference?.through ?? '');
  if (!m || Number(m[1]) !== reference.year) return null;
  const month = Number(m[2]);
  if (month !== reference.months || month < 1 || month > 11) return null;
  const months = month === 1 ? SHORT[0] : `${SHORT[0]}–${SHORT[month - 1]}`;
  return { year: reference.year, footnote: COPY.priceFootnote(reference.year, months), short: COPY.priceNote(months) };
}

// 'in 2026' → 'in 2026*' when `note` is the partial 2026; once per year.
export function starYear(text, note) {
  if (!note || typeof text !== 'string') return text;
  return text.replace(new RegExp(`\\bin ${note.year}\\b(?!\\*)`, 'g'), `in ${note.year}*`);
}

// The item's price in reference-year dollars: { year, value } from the
// 'In 2026 dollars (CPI)' fact, or null.
export function todayPrice(artifact) {
  for (const f of artifact.facts ?? []) {
    const m = /^In (\d{4}) dollars \(CPI\)$/.exec(f.label);
    if (m) return { year: m[1], value: f.value };
  }
  return null;
}
