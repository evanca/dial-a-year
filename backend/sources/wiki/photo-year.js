// Whether a picture's subject date fits the fact's year.
// Signals: the file's Commons date (DateTimeOriginal, from the file
// description or EXIF) and any year in its file name. A picture with a known
// date outside the year is dropped; one with no date is kept.
// No I/O here, so every rule is unit-tested.
import { isLogoFile } from './media.js';

const MIN = 1800;
const MAX = 2099;
const span = (from, to = from) => (from >= MIN && to <= MAX && from <= to ? [[from, to]] : []);

// One file-name token: "2010", "1950-05-13", "02-2014", "1953–1990", "1945-55"
// (a short range: past 12 it cannot be a month), "1960s".
function tokenYears(token) {
  let m = /^(\d{4})[–-](\d{4})$/.exec(token);
  if (m) return span(Number(m[1]), Number(m[2]));
  m = /^(\d{2})(\d{2})[–-](\d{2})$/.exec(token);
  if (m && Number(m[3]) > 12) return span(Number(m[1] + m[2]), Number(m[1] + m[3]));
  m = /^(\d{3})0s$/.exec(token);
  if (m) return span(Number(m[1]) * 10, Number(m[1]) * 10 + 9);
  m = /^(\d{4})(?:[–-]\d{2}){0,2}$/.exec(token) ?? /^(?:\d{1,2}[–-]){1,2}(\d{4})$/.exec(token);
  return m ? span(Number(m[1])) : [];
}

// Year spans [from, to] named in a file name, e.g. "File:2010_Malaysian_GP.jpg".
// Numbers inside ids ("GPN-2000-001979") are not years.
export function fileYears(name) {
  const base = String(name ?? '').replace(/^File:/i, '').replace(/\.[a-z0-9]{2,4}$/i, '');
  return base.split(/[\s_,;:()[\]{}.'"!?+&/]+/).flatMap(tokenYears);
}

// Year spans in a free-text date such as Commons' DateTimeOriginal:
// "13 May 1950", "circa 1950", "1940s", "between 1940 and 1945", "1953–1990".
export function textYears(text) {
  let s = String(text ?? '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ');
  const out = [];
  const take = (re, toSpan) => {
    s = s.replace(re, (...m) => {
      out.push(...toSpan(m));
      return ' ';
    });
  };
  take(/between\s+(\d{4})\s+and\s+(\d{4})/gi, (m) => span(Number(m[1]), Number(m[2])));
  take(/(?<!\d)(\d{4})\s*[–-]\s*(\d{4})(?!\d)/g, (m) => span(Number(m[1]), Number(m[2])));
  take(/(?<!\d)(\d{3})0s\b/g, (m) => span(Number(m[1]) * 10, Number(m[1]) * 10 + 9));
  take(/(?<!\d)(\d{4})(?!\d)/g, (m) => span(Number(m[1])));
  return out;
}

// 'in' when a known date falls in the year, 'out' when every known date is
// outside it, 'unknown' when no date is known.
export function photoVerdict(year, { file, date } = {}) {
  const spans = [...textYears(date), ...fileYears(file)];
  if (!spans.length) return 'unknown';
  return spans.some(([from, to]) => from <= year && year <= to) ? 'in' : 'out';
}

// Of a fact's candidate pages (best subject first), the one whose picture to
// use: the first with an in-year dated picture, else the first page when its
// picture is undated, else none. `images` maps a file to its rights and date.
// A logo is never usable (media.js isLogoFile).
export function pickPhotoPage(pages, images, year) {
  const usable = pages.filter((p) => p?.image && p.thumb && images.has(p.image) && !isLogoFile(p.image));
  const verdict = (p) => photoVerdict(year, { file: p.image, date: images.get(p.image).date });
  const dated = usable.find((p) => verdict(p) === 'in');
  if (dated) return dated;
  const first = usable[0];
  return first && first === pages[0] && verdict(first) === 'unknown' ? first : null;
}
