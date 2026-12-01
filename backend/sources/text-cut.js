// Cutting third-party text for a card without breaking a sentence in the
// middle ("World War II soldier-turned-U.S." stopped at an
// abbreviation). A sentence ends at . ! or ? followed by a space and a
// capital, digit or quote, unless the word before the stop is an
// abbreviation ("U.S.", "Dr.", "J.").
import { hasVerb } from './headline/rewrite.js';
import { clip } from './quality.js';

const ABBREVIATIONS = new Set(['mr', 'mrs', 'ms', 'dr', 'st', 'jr', 'sr', 'vs', 'no', 'mt', 'lt', 'col', 'gen', 'capt',
  'sgt', 'prof', 'rev', 'gov', 'sen', 'rep', 'inc', 'ltd', 'co', 'corp', 'ft', 'approx', 'etc', 'e.g', 'i.e']);
const STOP = /[.!?]["'”’)]?(?=\s+["'“‘(]?[A-Z0-9])/g;

const isAbbreviation = (before) => {
  const word = /([^\s\-–—(]+)$/.exec(before)?.[1] ?? '';
  return /^(?:[A-Za-z]\.)*[A-Za-z]$/.test(word) || ABBREVIATIONS.has(word.toLowerCase());
};

const squash = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();

// The text's sentences, in order.
export function sentences(text) {
  const s = squash(text);
  const out = [];
  let from = 0;
  for (const m of s.matchAll(STOP)) {
    if (m[0][0] === '.' && isAbbreviation(s.slice(from, m.index))) continue;
    out.push(s.slice(from, m.index + m[0].length).trim());
    from = m.index + m[0].length;
  }
  const rest = s.slice(from).trim();
  if (rest) out.push(rest);
  return out;
}

const PUNCTUATION = /[,;:](?=\s)|\s[–—-](?=\s)/g;
const LINKING = /\s(?=(?:and|but|while|which|who|that|as|after|before|following|with|marking|becoming|making)\s)/g;
const breaks = (head, rule, from) => [...head.matchAll(rule)].map((m) => m.index).filter((i) => i >= from).reverse();
// A cut must leave a clause with its verb: not "1980 United States
// presidential election: Republican challenger…" or "In one of the most
// famous FIFA World Cup matches…" (rebuild review). A short "Topic:"
// prefix does not count, and neither does an -s word that is no verb
// ("famous", "Congress", "bus").
// Nor stop inside parentheses or a quote: "(later known…" (1946),
// '…: "The Battle of France is over.' (1940).
const balanced = (kept) => (kept.match(/\(/g) ?? []).length === (kept.match(/\)/g) ?? []).length
  && (kept.match(/"/g) ?? []).length % 2 === 0 && (kept.match(/“/g) ?? []).length === (kept.match(/”/g) ?? []).length;
const keepsVerb = (kept) => hasVerb(kept.replace(/^[^:]{1,60}: /, '').replace(/\b[a-z]+(?:ous|ss|us)\b/g, 'x'));

// Text cut to `max` characters at the last whole sentence; else at a
// clause break, marked with "…": a comma, semicolon, colon or dash past
// half the room, else a linking word ("and", "which") past a third, else
// such punctuation past a third ("The protest of Mohamed Bouazizi, a
// street vendor in Tunisia, triggers the Tunisian Revolution…", not "… in
// Tunisia…"). A cut that leaves no verb is passed over; only text with
// no other break is cut at a word.
export function clipAtClause(text, max) {
  const s = squash(text);
  if (s.length <= max) return s;
  let kept = '';
  for (const sentence of sentences(s)) {
    const next = kept ? `${kept} ${sentence}` : sentence;
    if (next.length > max) break;
    kept = next;
  }
  if (kept.length >= max / 3 && balanced(kept)) return kept;
  const head = s.slice(0, max - 1);
  const at = [...breaks(head, PUNCTUATION, max / 2), ...breaks(head, LINKING, max / 3), ...breaks(head, PUNCTUATION, max / 3)]
    .find((i) => keepsVerb(head.slice(0, i)) && balanced(head.slice(0, i)));
  if (at !== undefined) return `${head.slice(0, at).replace(/[\s,;:]+$/, '')}…`;
  // A word cut never stops inside parentheses or a quote: "… goal
  // (nicknamed the "Hand…" becomes "… goal…".
  // Nor on a word that needs what follows ("… by the Treaty of…").
  const cut = clip(s, max);
  const paren = cut.lastIndexOf(' (');
  const quote = (cut.match(/"/g) ?? []).length % 2 ? cut.lastIndexOf(' "') : -1;
  const open = [paren > max / 3 && !cut.slice(paren).includes(')') ? paren : -1, quote > max / 3 ? quote : -1].filter((i) => i > 0);
  const word = open.length ? cut.slice(0, Math.min(...open)) : cut.replace(/…$/, '');
  return `${word.replace(/(?:\s+(?:of|the|a|an|to|by|in|on|at|for|with|and|or|from|into|as|across|over|under|between|through|after|before|during|against|near|about|its|their|his|her))+$/i, '')}…`;
}
