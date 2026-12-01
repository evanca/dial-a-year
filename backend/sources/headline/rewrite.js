// A Wikipedia event line rewritten as a short newspaper headline, by fixed
// rules only (no model), so a rebuild gives the same words:
//   "Lebanon hostage crisis: CNN reporter Jeremy Levin is freed from
//    captivity in Lebanon." → "CNN Reporter Jeremy Levin Freed from Captivity in Lebanon"
// First sentence and clause, no parentheses, no topic prefix, no leading
// "In the UK, …" phrase, no ", an animation studio," aside, no leading
// article before a common noun, "is/are + participle" → participle, cut at
// a comma or a linking word past MAX_WORDS, then headline title case.
// Returns null when what is left does not read as a headline.
import { MONTHS } from '../wiki/wikitext.js';

export const MAX_WORDS = 12;
const MIN_WORDS = 3;
// Past this many words even after cutting, the line is no headline.
// The board's clipping shows 14 words.
const MAX_LEFT = 14;

// Words a period can end without ending the sentence.
const ABBR = /(?:^|[\s(])(?:[A-Z]|U\.S|U\.K|U\.N|Mr|Mrs|Ms|Dr|St|Jr|Sr|Lt|Gen|Col|Sgt|Capt|Gov|Sen|Rep|No|Inc|Co|Corp|Ltd|vs|Mt|Ft|approx)\.$/;
const SMALL = new Set(['a', 'an', 'the', 'and', 'but', 'or', 'nor', 'for', 'so', 'yet', 'as', 'at', 'by', 'in', 'of', 'off', 'on', 'per', 'to', 'up', 'via', 'vs', 'vs.', 'from', 'into', 'with', 'over', 'onto', 'than', 'that']);
// Name particles stay as Wikipedia writes them ("Charles de Gaulle").
const PARTICLES = new Set(['de', 'del', 'della', 'di', 'do', 'du', 'da', 'das', 'dos', 'der', 'den', 'van', 'von', 'la', 'le', 'al', 'el', 'bin', 'ibn', 'y']);
const IRREGULAR = 'born|held|won|wins|sold|built|made|given|taken|chosen|sworn|found|shown|seen|known|led|hit|set|struck|beaten|broken|thrown|stolen|drawn|run|begun|sent|lost|left|freed|split|shut|put|cut|overthrown|withdrawn|hidden|undertaken|forbidden|written|spoken|worn|become|becomes|became|begin|begins|began|open|opens|win|meet|meets|met|take|takes|took|make|makes|go|goes|went|come|comes|came|fall|falls|fell|rise|rises|rose|leave|leaves|lead|leads|sign|signs|launch|launches|reach|reaches|join|joins|end|ends|hold|holds|sell|sells|close|closes|start|starts|land|lands|marry|marries|ban|bans|return|returns|release|releases|declare|declares|elect|elects|win';
const IRREGULAR_SET = new Set(IRREGULAR.split('|'));
const PASSIVE = new RegExp(`\\b(?:is|are) (?=(?:[a-z]+ed|${IRREGULAR})\\b)`, 'g');
// A word that can carry the headline: a past form, a third-person verb or a
// common irregular one. Plural nouns pass too; that is the price of no model.
const VERBISH = new RegExp(`^(?:[a-z]+(?:ed|es|s)|${IRREGULAR})$`);
// A headline cannot stop on a word that announces what follows.
// Nor on a word that needs its object or agent ("… Coalition Led", "… and Won").
const DANGLING = /\b(?:decides|announces|says|states|declares|agrees|votes|recommends|reveals|claims|confirms|reports|rules|becomes|begins|is|are|was|were|led|leads|headed|won|along|initiated|forcing|billed|intended|response|exchange|due|go|first|right|country|seen|urged|angered|leaked|and|band|while|forced|involved|back|calls|sworn)$/i;
// Nor open on a time phrase with its clause cut away ("Four months after …").
const TIME_LEAD = /^(?:\S+ ){0,2}(?:after|before|since|ago)\b/i;
// A plural noun is no verb: an -s word after one of these does not count.
const NOUN_BEFORE = new Set(['the', 'a', 'an', 'his', 'her', 'their', 'its', 'our', 'of', 'in', 'on', 'by', 'from', 'for', 'with', 'and',
  'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'several', 'many', 'some', 'all', 'these', 'those', 'first', 'new']);
// Linking words a long headline may be cut before (the cause, the setting).
// No " and ": it joins names ("Japan and the Republic of Korea").
const LINKS = [' after ', ' following ', ' in order to ', ' as part of ', ' amid ', ' despite ', ' when ', ' while ', ' which ', ' where ', ' with ', ' as ', ' in ',
  ' for ', ' at ', ' on ', ' to ', ' by ', ' from ', ' under ', ' during ', ' into ', ' onto ', ' against ', ' across ', ' near '];
// A sentence that opens with where or when: "In a press release …, that
// is included …, Paul McCartney announces …" (dropLead).
const LEAD = /^(?:In|At|On|During|After|Following|Before|Since|By|With|Under|Amid|Throughout) /;
// ", an animation studio," / ", led by General Suharto," / ", which …,".
const ASIDE = /, (?:(?:an?|the|one|led|known|also|which|that|who|whose|then|now|formerly|later|including|based|located|named|called|its|his|her|their)\b|(?!followed\b)[a-z]+ed\b)[^,]{0,90},(?= )/g;
// A date left over from the line's own date ("|September 8]] – ", "October 8 – ").
const DATE_LEFT = new RegExp(`^\\|?(?:${MONTHS.join('|')})(?: \\d{1,2})?\\]*\\s*[–—-]\\s*`);
// Openings that leave a clause without its subject ("Having analyzed …").
const NO_SUBJECT = /^(?:Having|As|Elected|Newly|Commencement)\b/;

const words = (s) => s.split(' ').filter(Boolean).length;
// A quote opened and not closed: '… Performance of "Stairway' (1971) was
// cut inside the song title.
export const openQuote = (s) => (s.match(/"/g) ?? []).length % 2 === 1
  || (s.match(/“/g) ?? []).length > (s.match(/”/g) ?? []).length;
// An -s word is a plural noun, not a verb, after a determiner or number,
// before "of", or as the last word ("Six United States diplomats").
const plural = (w, before, after) => /s$/.test(w) && !/ed$/.test(w)
  && (NOUN_BEFORE.has(String(before).toLowerCase()) || after === 'of' || (after === undefined && !IRREGULAR_SET.has(w)));
// An -ed word after a determiner or an ordinal is an adjective ("the crewed
// Soyuz", "28th animated film").
const DETERMINER = /^(?:the|a|an|his|her|their|its|our|first|new|\d+(?:st|nd|rd|th)?)$/i;
const adjective = (w, before) => /ed$/.test(w) && DETERMINER.test(String(before));
// The first word is the subject, never the verb ("Tennis match between …").
export const hasVerb = (s) => s.split(' ').some((w, i, all) => i > 0 && VERBISH.test(w) && !SMALL.has(w)
  && !plural(w, all[i - 1], all[i + 1]) && !adjective(w, all[i - 1]));
// "… becomes the first person" with its "to go into space" cut away.
// Or "… Becomes the First Arab Leader" (1977), with its "to visit Israel"
// cut away; "First iPad Released" is whole.
const SUPERLATIVE_LEFT = /\b(?:first|youngest|oldest|last|only|largest|longest|biggest|highest|fastest) [A-Za-z]+$|\bthe first (?:[A-Za-z-]+ ){0,2}(?:leader|person|woman|man|country|nation|team|player|state)$/i;

function firstSentence(s) {
  for (const m of s.matchAll(/\. (?=["“‘'(]?[A-Z0-9])/g)) {
    if (!ABBR.test(s.slice(0, m.index + 1))) return s.slice(0, m.index + 1);
  }
  return s;
}

function firstClause(s) {
  const semi = s.split('; ')[0];
  const [head, ...rest] = semi.split(/ [–—] /);
  return rest.length && words(head) >= MIN_WORDS ? head : semi;
}

// "Vietnam War: The Tet Offensive begins" → "The Tet Offensive begins".
// A colon inside a linked title ("Star Trek: The Motion Picture") stays.
function dropTopic(s, links) {
  const at = s.indexOf(': ');
  if (at < 0 || words(s.slice(0, at)) > 6) return s;
  const name = s.slice(0, at + 2);
  if (links.some((l) => l.includes(': ') && (l.startsWith(name) || name.endsWith(l.slice(0, l.indexOf(': ') + 2))))) return s;
  const rest = s.slice(at + 2);
  return words(rest) >= 4 ? rest : s;
}

// Drops a part only when a headline with a verb is left.
const unless = (s, next) => (words(next) >= 4 && hasVerb(next) ? next : s);

// The leading phrase up to the first comma that starts the headline proper:
// "In Acapulco, Mexico, Margaret Gardiner …" skips "Mexico," (a place goes on).
function dropLead(s) {
  if (!LEAD.test(s)) return s;
  for (const m of s.matchAll(/, (?=["“]?[A-Z0-9]|(?:the|a|an) )/g)) {
    if (m.index > 140) break;
    const rest = s.slice(m.index + 2);
    if (/^[A-Z][\w.'’-]*(?: [A-Z][\w.'’-]*)*, /.test(rest)) continue;
    return unless(s, rest);
  }
  return s;
}

// The longest prefix of at most MAX_WORDS (and at least 4) ending before
// a comma, else before a linking word; unchanged when there is none.
function shorten(s) {
  if (words(s) <= MAX_WORDS) return s;
  // Never right after a number: "spills 80,000 | to 100,000 barrels".
  const fits = (cut) => cut > 0 && words(s.slice(0, cut)) >= 4 && words(s.slice(0, cut)) <= MAX_WORDS
    && hasVerb(s.slice(0, cut)) && !openQuote(s.slice(0, cut)) && !/(?:\d|[a-z]ing| to [a-z]+)$/.test(s.slice(0, cut));
  const commas = [...s.matchAll(/, /g)].map((m) => m.index).filter(fits);
  if (commas.length) return s.slice(0, commas.at(-1));
  const links = LINKS.flatMap((w) => [...s.matchAll(new RegExp(w, 'g'))].map((m) => m.index)).filter(fits);
  return links.length ? s.slice(0, Math.max(...links)) : s;
}

// The first letter up, past any opening quote; "13th" stays.
function capital(word) {
  const i = word.search(/[^"“‘'(]/);
  if (i < 0 || !/[a-z]/.test(word.charAt(i))) return word;
  return word.slice(0, i) + word.charAt(i).toUpperCase() + word.slice(i + 1);
}

// Headline title case: small words and name particles stay lower case
// (except first or after a colon); a word Wikipedia already capitalises
// mid-word ("iPod", "eBay", "al-Hafiz") and "a.m." are left alone.
export function titleCase(s) {
  const parts = s.split(' ');
  return parts.map((word, i) => {
    const bare = word.replace(/^["“‘'(]+|["”’'),:]+$/g, '');
    const lead = i === 0 || /:$/.test(parts[i - 1]);
    if (/^[a-z]+[-'’]?[A-Z]/.test(bare) || /^\d/.test(bare) || /^[a-z](?:\.[a-z])+\.?$/.test(bare)) return word;
    if (!lead && SMALL.has(bare)) return word;
    if (!lead && PARTICLES.has(bare)) return word;
    return word.split('-').map(capital).join('-');
  }).join(' ');
}

// `links` are the line's link targets (wikitext.js), to keep linked titles whole.
export function headline(text, links = []) {
  let s = String(text ?? '').replace(/\s*\([^()]*\)/g, '').replace(/\s+/g, ' ').trim().replace(DATE_LEFT, '');
  s = dropTopic(firstClause(firstSentence(s)), links);
  s = dropLead(s);
  s = unless(s, s.replace(ASIDE, ''));
  s = s.replace(PASSIVE, '');
  s = s.replace(/^(?:[Tt]he|[Aa]n?) (?=[a-z])/, '');
  // "at 14:11:22 UTC": a clock time is no headline.
  s = s.replace(/ at \d{1,2}:\d{2}(?::\d{2})?(?: [A-Z]{2,4})?\b/g, '');
  s = shorten(s);
  // "… split into three: Davao del Norte": the list after a colon goes,
  // unless the colon is inside a linked title.
  const colon = s.lastIndexOf(': ');
  if (colon > 0 && !links.some((l) => l.includes(': ') && s.includes(l))) s = unless(s, s.slice(0, colon));
  s = s.replace(/[\s,;:–—-]+$/, '');
  if (!ABBR.test(s)) s = s.replace(/\.+$/, '');
  s = s.replace(/^["“]([^"”]*)$/, '$1');
  const last = s.split(' ').at(-1);
  if (words(s) < MIN_WORDS || words(s) > MAX_LEFT || !hasVerb(s) || openQuote(s)) return null;
  if (SMALL.has(last) || PARTICLES.has(last) || DANGLING.test(s) || TIME_LEAD.test(s) || NO_SUBJECT.test(s) || SUPERLATIVE_LEFT.test(s)) return null;
  return titleCase(capital(s));
}
