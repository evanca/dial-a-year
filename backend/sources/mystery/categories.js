// The Wikipedia categories the mystery pin reads, each with the kind
// of card it gives, and how an article in them gets its date. Famous
// paranormal claims (a poltergeist case, a ghost photograph) are in;
// haunted places, horror books, plain hoaxes and missing-person
// cases are left out on purpose: a place is no event, a made-up poet or
// species is not spooky, and real victims and living families are no party
// game (no "Missing people", "Mass disappearances", "Bermuda Triangle" or
// "Unsolved crimes" category: an airliner lost with people aboard is too
// heavy). The mass-hysteria and unsolved-astronomy categories
// are not read either: the pin is sightings, signals and cryptids.
// No I/O here.
import { inYear, wikidataDate } from '../quality.js';
import { qidOf } from '../wiki/api.js';
import { sentences } from './text.js';

// Wider categories whose articles count only when their lead says
// what makes them a case (`cue`): a pirate broadcast nobody traced (the Max
// Headroom incident; a protest whose maker the lead names is no mystery),
// a candidate alien signal (not a message sent out, a project or a scale),
// and a winged cryptid somebody sighted (not a figure of myth).
const UNTRACED = /\bunidentified\b|\bunknown\b|\bunsolved\b|\bnever (?:been )?(?:identified|traced|caught|found)\b|\bextraterrestrial|\bgalactic\b|\baliens?\b/i;
const CANDIDATE_SIGNAL = /\bcandidate\b/i;
const SIGHTED = /\bsight(?:ed|ings?)\b|\breported(?:ly)?\b|\bwitness\w*/i;

// The mystery categories come first: an article in both (a cryptid that is
// also an "alleged extraterrestrial being") gives a mystery card. A category
// is its name, or { name, cue } for one whose articles need the cue; plain
// categories come before cued ones, so an article in both needs no cue.
export const CATEGORIES = {
  mystery: [
    'Unexplained phenomena', 'Unidentified sounds', 'Internet mysteries', 'Globsters', 'Anomalous weather', 'Cryptids',
    'Ghost ships', 'Unexplained disappearances', 'Poltergeists', 'Paranormal hoaxes',
    { name: 'Pirate television', cue: UNTRACED },
    { name: 'Search for extraterrestrial intelligence', cue: CANDIDATE_SIGNAL },
    { name: 'Avian humanoids', cue: SIGHTED },
  ],
  ufo: [
    'Collective UFO sightings', 'UFO crashes', 'UFO photographs', 'Alleged UFO-related aviation incidents',
    'Alien abduction reports', 'UFO-related phenomena', 'Unidentified flying objects', 'Alleged extraterrestrial beings',
    ...['Australia', 'Belgium', 'Brazil', 'Canada', 'China', 'France', 'Germany', 'Iran', 'Italy', 'Mexico',
      'New Zealand', 'Norway', 'Poland', 'Russia', 'South Africa', 'Spain', 'Sweden', 'the United Kingdom', 'the United States']
      .map((c) => `UFO sightings in ${c}`),
  ],
};

// Never a sighting's own page, even when a list row links it: a person (a
// witness or a writer). Matched through subclasses.
export const NOT_SIGHTINGS = ['Q5'];
// Never a category card either: a person, a written work, film, TV series,
// piece of music, game, comic or artwork about it, an organisation, a
// fictional character, a publication, and Wikipedia's own list and
// disambiguation pages. An item with no class at all (a list or report
// page, mostly) is left out too.
export const NOT_EVENTS = [...NOT_SIGHTINGS, 'Q47461344', 'Q43229', 'Q11424', 'Q5398426', 'Q2188189', 'Q7889', 'Q1004',
  'Q4502142', 'Q95074', 'Q732577', 'Q13406463', 'Q4167410'];

// Dates in order of preference: point in time, start time, discovery date, inception.
export const DATE_PROPS = ['P585', 'P580', 'P575', 'P571'];
// A multi-year event's span: start time to end time.
const START = 'P580';
const END = 'P582';
// The longest span a case counts in every year of: a wave of
// sightings, not a phenomenon reported for decades.
export const MAX_SPAN = 5;

const isA = (classes) => `EXISTS { ?item wdt:P31/wdt:P279* ?c. FILTER(?c IN (${classes.map((q) => `wd:${q}`).join(', ')})) }`;

// One query for every candidate: its sitelinks, whether it is a thing to
// leave out, and its dates.
export const mysteryQuery = (qids) => `SELECT ?item ?links ?skip ?person ?prop ?date ?prec WHERE {
  VALUES ?item { ${qids.map((q) => `wd:${q}`).join(' ')} }
  ?item wikibase:sitelinks ?links.
  BIND(${isA(NOT_SIGHTINGS)} AS ?person)
  BIND((${isA(NOT_EVENTS)} || !EXISTS { ?item wdt:P31 ?any }) AS ?skip)
  OPTIONAL {
    VALUES (?prop ?p ?psv) { ${[...DATE_PROPS, END].map((p) => `("${p}" p:${p} psv:${p})`).join(' ')} }
    ?item ?p ?st. ?st ?psv ?v. ?v wikibase:timeValue ?date; wikibase:timePrecision ?prec.
  }
}`;

// qid → { links, skip, person, date, start, end } from the query rows;
// `date` is the most preferred dated property at its precision, `start`
// and `end` the start and end time; each null when Wikidata has none.
const yes = (v) => v === 'true' || v === '1';
export function itemFacts(rows) {
  const out = new Map();
  for (const row of rows) {
    const qid = qidOf(row.item);
    if (!qid) continue;
    const item = out.get(qid) ?? { links: Number(row.links) || 0, skip: false, person: false, date: null, start: null, end: null, rank: Infinity };
    item.skip ||= yes(row.skip);
    item.person ||= yes(row.person);
    const rank = DATE_PROPS.indexOf(row.prop);
    const date = wikidataDate(row.date, row.prec);
    if (date && rank >= 0 && rank < item.rank) Object.assign(item, { date, rank });
    if (date && row.prop === START) item.start ??= date;
    if (date && row.prop === END) item.end ??= date;
    out.set(qid, item);
  }
  return out;
}

// The years a lead's first sentence dates its case to: the one year it
// names ("… washed ashore … in 2008."), or every year of the one span it
// names ("from November 15, 1966, to December 15, 1967", "1989–90"), at
// most MAX_SPAN. Null for none, a decade, or two years that are no span.
const YEAR = /(?<!\d)(1[89]\d\d|20\d\d)(?!\d|s\b)/g;
const RANGE = /(?<!\d)(1[89]\d\d|20\d\d)\s*[–-]\s*(\d{4}|\d{2})(?![\d–-]|s\b)/;
const SPAN_WORDS = /\bfrom\b[^.]*?(?<!\d)(1[89]\d\d|20\d\d)(?!\d)[^.]*?\b(?:to|until|through)\b[^.]*?(?<!\d)(1[89]\d\d|20\d\d)(?!\d)/;
export function leadYears(extract) {
  const first = sentences(extract, 1);
  const years = [...new Set([...first.matchAll(YEAR)].map((m) => Number(m[1])))];
  const range = RANGE.exec(first);
  let span = null;
  if (range) {
    const [, a, b] = range;
    span = [Number(a), Number(b.length === 2 ? a.slice(0, 2) + b : b)];
  } else if (years.length === 2) {
    const words = SPAN_WORDS.exec(first);
    if (words) span = [Number(words[1]), Number(words[2])];
  }
  if (span) {
    const [a, b] = span;
    const named = new Set(years.filter((y) => y < a || y > b));
    if (named.size || b <= a || b - a + 1 > MAX_SPAN) return null;
    return Array.from({ length: b - a + 1 }, (_, i) => String(a + i));
  }
  return years.length === 1 ? [String(years[0])] : null;
}
// The one year a lead's first sentence names, else null.
export const leadYear = (extract) => {
  const years = leadYears(extract);
  return years?.length === 1 ? years[0] : null;
};

// Whether an article in a UFO category is about a sighting: its lead names
// one. The categories also hold the places and buildings near a sighting
// (an apartment block dated by when it was built is no 1967 UFO).
const UFO_CUE = /\bUFOs?\b|\bUAPs?\b|unidentified|flying (?:saucer|disc|object)|sighting|extraterrestrial|alien|abduct/i;
export const aboutSighting = (extract) => UFO_CUE.test(String(extract ?? ''));

// The date an article's card carries for `year`, or null when the article
// does not date its case to the year. Wikidata's date when it falls in the
// year; else, for a multi-year case, the year when it lies in
// Wikidata's start-to-end span: the start date in the first year, the plain
// year after. With no Wikidata date at all, the lead's year or span.
export function articleDate({ date, start, end }, extract, year) {
  if (date && inYear(date, year)) return date;
  const from = Number(start?.slice(0, 4));
  const to = Number(end?.slice(0, 4));
  if (from && to > from && to - from + 1 <= MAX_SPAN && year >= from && year <= to) return year === from ? start : String(year);
  if (date) return null;
  return leadYears(extract)?.includes(String(year)) ? String(year) : null;
}
