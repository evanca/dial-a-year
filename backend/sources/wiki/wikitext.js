// Reads the dated lines of a Wikipedia year article ("1985") from its
// wikitext. Only the "Events" section, only bullet lines; each becomes
// { date, text, links }. Markup is stripped to plain text; nothing here is
// ever rendered as HTML.
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December'];
const MONTH = MONTHS.join('|');
const DATE = new RegExp(`^(?:\\[\\[)?(${MONTH})(?: (\\d{1,2}))?(?:\\]\\])?`);
// The end of a date range ("[[July 20]]–[[August 4]]"): only a date link,
// so a line's subject ("– [[Franklin D. Roosevelt]] and …") stays.
// Also "[[June 9]] to [[July 9]]" (2006) and "{{ndash}}" (2023).
const RANGE = new RegExp(`^\\s*(?:–|&ndash;|\\{\\{ndash\\}\\}|-|to)\\s*\\[\\[(?:${MONTH})(?: \\d{1,2})?(?:\\|[^\\]]*)?\\]\\]`);
const SEPARATOR = /^\s*(?:–|&ndash;|\{\{ndash\}\}|—|&mdash;|\{\{mdash\}\}|-)\s*/;
const NOT_SUBJECT = new RegExp(`^(?:File|Image|Category|List of|[a-z]{2,3}):|^(?:${MONTH})( \\d{1,2})?$|^\\d{1,4}s?$`, 'i');
const MAX_LINES = 400;

const pad = (n) => String(n).padStart(2, '0');

// One template to plain text: a few keep a value, the rest go.
function template(body) {
  const [name, ...args] = body.split('|').map((s) => s.trim());
  const plain = args.filter((a) => !a.includes('='));
  switch (name.toLowerCase()) {
    case 'convert': return plain.slice(0, 2).join(' ');
    case 'ill': case 'lang': case 'nowrap': case 'nobr': return plain[name.toLowerCase() === 'lang' ? 1 : 0] ?? '';
    default: return '';
  }
}

export function plainText(wikitext) {
  let s = wikitext
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<ref[^>]*\/>/gi, '')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '');
  for (let i = 0; i < 10 && /\{\{[^{}]*\}\}/.test(s); i += 1) s = s.replace(/\{\{([^{}]*)\}\}/g, (_, b) => template(b));
  s = s
    .replace(/\[\[(?:File|Image):[^\]]*\]\]/gi, '')
    .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1')
    .replace(/\[\[([^\]]*)\]\]/g, '$1')
    .replace(/\[https?:\/\/\S+ ([^\]]*)\]/g, '$1')
    .replace(/'{2,}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&ndash;/g, '–').replace(/&mdash;/g, '—').replace(/&amp;/g, '&')
    .replace(/[\u0000-\u001f\u007f]/g, ' ');
  // A dropped template can leave "(, Odin den' …)" or "()" behind (1962's
  // {{langx|ru|…}}).
  return s.replace(/\s+/g, ' ').replace(/\s+([.,;:])/g, '$1')
    .replace(/\(\s*[,;]\s*/g, '(').replace(/\s*\(\s*\)/g, '')
    // "her debut album,Taylor Swift." (2006): a comma always takes a space.
    .replace(/([a-z]),(?=[A-Z])/g, '$1, ')
    .trim();
}

// Link targets in order, without dates, years, files or other wikis.
export function linksOf(wikitext) {
  const clean = wikitext.replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '');
  const out = [];
  for (const [, target] of clean.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g)) {
    const t = target.trim();
    if (t && !NOT_SUBJECT.test(t) && !out.includes(t)) out.push(t);
  }
  return out;
}

function section(wikitext, name) {
  const lines = wikitext.split('\n');
  const start = lines.findIndex((l) => new RegExp(`^==\\s*${name}\\s*==\\s*$`).test(l));
  if (start < 0) return [];
  const end = lines.findIndex((l, i) => i > start && /^==[^=]/.test(l));
  return lines.slice(start + 1, end < 0 ? undefined : end);
}

// A leading date: { date, rest } where date is YYYY-MM-DD or YYYY-MM.
function leadingDate(body, year) {
  const m = DATE.exec(body);
  if (!m) return null;
  const month = MONTHS.indexOf(m[1]) + 1;
  const day = m[2] ? Number(m[2]) : null;
  if (day !== null && (day < 1 || day > 31)) return null;
  let rest = body.slice(m[0].length).replace(RANGE, '');
  rest = rest.replace(SEPARATOR, '');
  return { date: `${year}-${pad(month)}${day ? `-${pad(day)}` : ''}`, rest };
}

// [{ date, text, links }] for the Events section of a year article.
export function parseEvents(wikitext, year) {
  const events = [];
  let month = null; // from a ===Month=== heading
  let parent = null; // date of the last top-level line, for ** lines
  for (const line of section(wikitext, 'Events').slice(0, MAX_LINES * 2)) {
    const heading = /^===\s*([^=]+?)\s*===/.exec(line);
    if (heading) {
      const i = MONTHS.indexOf(heading[1]);
      month = i < 0 ? null : `${year}-${pad(i + 1)}`;
      parent = null;
      continue;
    }
    const bullet = /^(\*+)\s*(.*)$/.exec(line);
    if (!bullet) continue;
    const top = bullet[1].length === 1;
    const lead = leadingDate(bullet[2], year);
    const date = lead?.date ?? (top ? month : parent ?? month);
    const body = lead ? lead.rest : bullet[2];
    if (top) parent = date;
    if (!plainText(body)) continue; // a date-only line heads ** lines
    if (!date) continue;
    events.push({ date, text: plainText(body), links: linksOf(body) });
    if (events.length >= MAX_LINES) break;
  }
  return events;
}

const MONTH_DAY = new RegExp(`(${MONTH}) (\\d{1,2}), (\\d{4})|(\\d{1,2}) (${MONTH}) (\\d{4})|(${MONTH}) (\\d{4})|(\\d{4})`);

// A plain-text date ("March 28, 1985", "28 March 1985", "1985") as ISO.
export function isoDate(text) {
  const m = MONTH_DAY.exec(text ?? '');
  if (!m) return null;
  if (m[1]) return `${m[3]}-${pad(MONTHS.indexOf(m[1]) + 1)}-${pad(m[2])}`;
  if (m[4]) return `${m[6]}-${pad(MONTHS.indexOf(m[5]) + 1)}-${pad(m[4])}`;
  if (m[7]) return `${m[8]}-${pad(MONTHS.indexOf(m[7]) + 1)}`;
  return m[9];
}

const IPA = /[ˈˌːˑəɐɪʊɔæɛœøɑɒʌʁʃʒθðŋɲɹɾʔχɣβɕʑʎ̯̃]/u;
// A pronunciation or language-label part of a lead parenthetical: empty (a
// stripped audio template), IPA in [] or //, "listen", or "German: …",
// "also US: …", "French pronunciation: …".
const isPronunciation = (part) => {
  const p = part.replace(/^[\s,]+|[\s,]+$/g, '');
  if (!p || /^(listen|pronounced\b)/i.test(p)) return true;
  if (/^(?:also )?[A-Z][\w.]*(?: [\w.]+)?:/.test(p)) return true;
  return [...p.matchAll(/\[([^\]]*)\]|\/([^/]*)\//g)].some((m) => IPA.test(m[1] ?? m[2]));
};

// A Wikipedia lead without pronunciation leftovers: "Heinrich Böll (; German:
// [ˈhaɪnʁɪç …] ; 21 December 1917 – 16 July 1985) was" keeps only the dates.
// A parenthetical of only pronunciation goes; one without any is untouched.
export function cleanLead(text) {
  return String(text ?? '').replace(/\s*\(([^()]*)\)/g, (whole, inside) => {
    const parts = inside.split(';');
    const kept = parts.filter((part) => !isPronunciation(part));
    if (kept.length === parts.length) return whole;
    return kept.length ? ` (${kept.map((p) => p.trim()).join('; ')})` : '';
  });
}

// The death date in a biography's first sentence: "Name (born …; July 7,
// 1887 – March 28, 1985) was …" gives 1985-03-28. Null when not stated.
export function deathDateOf(extract) {
  const open = extract?.indexOf('(') ?? -1;
  if (open < 0 || open > 200) return null;
  let depth = 0;
  let close = -1;
  for (let i = open; i < extract.length && close < 0; i += 1) {
    if (extract[i] === '(') depth += 1;
    if (extract[i] === ')' && --depth === 0) close = i;
  }
  const inside = extract.slice(open + 1, close < 0 ? undefined : close);
  const parts = inside.split(/\s[–-]\s|–/);
  return parts.length > 1 ? isoDate(parts.at(-1)) : null;
}
