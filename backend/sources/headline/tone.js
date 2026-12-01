// What a headline must not be in a Halloween party game: deaths, violence,
// abuse, combat or graphic disaster. Two rules, both applied to the whole
// Wikipedia line, not just the headline left after trimming:
// - GRIM: words that describe killing, death toll, violence, combat or abuse.
// - DENY: subjects the launch-year review or the
//   headline review flagged, matched against the line's links, for lines
//   whose wording slips past GRIM.
// A treaty, election, coup or crisis told without such words stays: it is
// the year's news.
// The mystery pin (sources/mystery.js) uses the same rules, except for the
// words its own subject is made of: a ship or craft that vanished, a UFO
// that "crashed", an alien "abduction", and a broadcast "hijacking". A
// missing person is never one of its subjects, and a card still naming
// deaths or violence is dropped.
const MYSTERY_WORDS = new Set(['disappear\\w*', 'missing', 'crash(?:es|ed)?', 'abduct\\w*']);

// The Holocaust and mass persecution (rebuild review of 1940–1944: the
// Warsaw Ghetto, the Wannsee Conference, the deportation of the Crimean
// Tatars). The war itself stays on the events pin; these do not.
const PERSECUTION = [
  'Holocaust', 'ghettos?', 'concentration camps?', 'extermination', 'death camps?', 'Final Solution',
  'deport(?:s|ed|ing|ation|ations)?', 'Einsatzgruppen',
];

// Hard drugs (1955's mescaline trip filmed for television).
const DRUGS = ['mescaline', 'LSD', 'heroin', 'cocaine', 'crack cocaine', 'narcotics?', 'drug (?:deals?|trafficking|cartels?|lords?)'];

const TERMS = [
  'kill(?:s|ed|ing|ings|er|ers)?', 'dead', 'deaths?', 'die', 'dies', 'died', 'dying', 'earthquakes?', 'collisions?',
  'collided', 'mortar', 'stampede', 'attacked', 'attacking', 'murder\\w*', 'massacre\\w*',
  'shoot(?:s|ing|ings)?', 'shot', 'gunm[ae]n', 'gunfire', 'bomb(?:s|ed|ing|ings|er|ers)?', 'terror\\w*',
  'suicid\\w*', 'rap(?:e|ed|es|ist|ists)', 'sexual\\w*', 'assassinat\\w*', 'execut(?:e|ed|es|ion|ions)',
  'genocid\\w*', 'hostages?', 'hijack\\w*', 'tortur\\w*', 'lynch\\w*', 'stab(?:s|bed|bing)', 'behead\\w*',
  'casualt\\w*', 'victims?', 'wound(?:s|ed)?', 'injur\\w*', 'fatal\\w*', 'atrocit\\w*', 'abus(?:e|ed|es|ive)',
  'molest\\w*', 'kidnap\\w*', 'corpses?', 'slaughter\\w*', 'pogroms?', 'riot(?:s|ers|ing)?', 'perish\\w*',
  'drown\\w*', 'starv\\w*', 'famine', 'attacks?', 'explosions?', 'disaster', 'crash(?:es|ed)?',
  'mass graves?', 'ethnic cleansing', 'gas(?:sed|sing)', 'detonat\\w*', 'shelling', 'shells', 'airstrikes?',
  'serious burns', 'assault\\w*', 'abduct\\w*', 'disappear\\w*', 'missing', 'arson\\w*', 'overdos\\w*', 'mutilat\\w*',
  'siege', 'missiles?', 'battles?', 'offensive', 'insurgen\\w*', 'violence', 'war crimes?', 'flee', 'fled',
  // Combat, invasion and destruction, however plainly told.
  'invad\\w*', 'invasion', 'troops', 'warships?', 'fighter jets?', 'air ?strikes?', 'air campaign', 'fighting',
  'mercenar\\w*', 'retaliat\\w*', 'devastat\\w*', 'destroy\\w*', 'derail\\w*', 'hazardous', 'explod\\w*', 'explosives?',
  'rams', 'rebels?', 'uprising', 'interven(?:e|ed|es|tion)', 'crackdown', 'violent', 'civil war', 'conflict',
  'graves?', 'set fire', 'nuclear (?:tests?|devices?|weapons?)', 'cyberattacks?', 'liberated', 'prison\\w*', 'Guantanamo',
  'Nazi\\w*', 'abortion', ...PERSECUTION, ...DRUGS,
];
const wordsRule = (terms) => new RegExp(`\\b(?:${terms.join('|')})\\b`, 'i');
export const GRIM = wordsRule(TERMS);
// A mystery is about the unexplained, so a card that finds bodies or the
// deceased is out as well. A hijacking is checked on its own (HIJACK).
export const MYSTERY_GRIM = wordsRule([...TERMS.filter((t) => !MYSTERY_WORDS.has(t) && t !== 'hijack\\w*'), 'deceased', 'bod(?:y|ies)', 'skeletons?']);

// Wikipedia article titles reviewed as unfit (exact titles, as linked). The
// events topic drops a line linking one too (wikipedia.js).
export const DENY = new Set([
  'Lolita',
  'Columbine High School massacre',
  'Heysel Stadium disaster',
  'Japan Air Lines Flight 123',
  '2010 Polish Air Force Tu-154 crash',
  'Charles Manson',
  'Manson Family',
  'O. J. Simpson',
  'Murder trial of O. J. Simpson',
  'Josef Mengele',
  'Pol Pot',
  'Khmer Rouge',
  'Khmer Rouge Tribunal',
  // Rebuild review of all years: the Andes crash survivors' story, human
  // experiments, a sex manual, terror groups and their leaders, and a sex
  // offender on the people pin (sources/wikidata.js reads this list too).
  'Uruguayan Air Force Flight 571',
  'MKUltra',
  'The Joy of Sex',
  'Al-Qaeda',
  'Osama bin Laden',
  'Abu Bakr al-Baghdadi',
  'Jeffrey Epstein',
  'Adolf Eichmann',
]);

// People reviewed as unfit for the people pin only:
// the events of their year may still link them. Exact article titles.
export const PEOPLE_DENY = new Set([
  'Adolf Hitler',
]);

// Films reviewed as unfit for the movies pin and its horror pick (owner
// picks), by TMDB id: the next horror film leads instead.
export const FILM_DENY = new Map([
  [48714, 'The Big Shave'], // 1967
  [15516, 'The Last House on the Left'], // 1972
]);

// Releases reviewed as unfit for the music pin, as
// "title — artist" in lower case: the next release fills the place.
export const RELEASE_DENY = new Set([
  'virgin killer — scorpions', // 1976
]);
// Artists reviewed as unfit for the music pin, any release, by lead artist
// in lower case: Burzum, whose sole member was convicted of murder (owner
// pick, 1994).
export const ARTIST_DENY = new Set([
  'burzum',
]);
export const isReleaseDenied = (title, artist) => ARTIST_DENY.has(String(artist ?? '').trim().toLowerCase())
  || RELEASE_DENY.has(`${title} — ${artist ?? ''}`.trim().toLowerCase());

// Wikipedia titles ignore the case of their first letter ("al-Qaeda").
export const isDenied = (title) => DENY.has(title) || DENY.has(title.charAt(0).toUpperCase() + title.slice(1));
export const denied = (line) => line.links.some(isDenied);
export const fitForParty = (line) => !GRIM.test(line.text) && !denied(line);

// The events pin keeps the year's big stories, wars, riots and quakes
// included, so it is held to a narrower rule than headlines: no
// death toll, killing, massacre, pogrom, abuse or persecution (the
// Holocaust, ghettos, deportations), no hard drugs, and no reviewed subject.
// A war story may stay, but only one a year (wikipedia.js WAR_MAX).
// The Stonewall riots or the Haiti earthquake stay; the Heysel and JAL 123
// death tolls go.
export const EVENT_GRIM = wordsRule([
  'kill(?:s|ed|ing|ings|er|ers)?', 'dead', 'deaths?', 'died', 'massacre\\w*', 'murder\\w*', 'pogroms?',
  'genocid\\w*', 'suicid\\w*', 'execut(?:e|ed|es|ion|ions)', 'shoot(?:s|ing|ings)?', 'gunm[ae]n', 'terror\\w*',
  'bomb(?:s|ed|ing|ings|er|ers)?', 'hostages?', 'rap(?:e|ed|es|ist|ists)', 'sexual\\w*', 'abus(?:e|ed|es|ive)',
  'tortur\\w*', 'lynch\\w*', 'casualt\\w*', 'victims?', 'atrocit\\w*', 'mass graves?', 'ethnic cleansing',
  'hijack\\w*', 'fatalit\\w*', 'chemical (?:attacks?|weapons?)', ...PERSECUTION, ...DRUGS,
]);
export const fitForEvents = (line) => !EVENT_GRIM.test(line.text) && !denied(line);

// Reviewed rewordings of a line that is the year's story but leads with a
// grim detail, keyed by an article the line links (the Arab
// Spring card led with an "attempted suicide"). Applied to every line read
// from the year article (wiki/year-events.js), so events and headlines tell
// it the same way. The 2010 article links the line's article as "suicide
// of Mohamed Bouazizi".
const BOUAZIZI = [/\bThe attempted suicide of Mohamed Bouazizi\b/, 'The protest of Mohamed Bouazizi'];
export const REWORD = new Map([
  ['Mohamed Bouazizi', BOUAZIZI],
  ['Suicide of Mohamed Bouazizi', BOUAZIZI],
  ['suicide of Mohamed Bouazizi', BOUAZIZI],
]);
export function reword(line) {
  let { text } = line;
  for (const t of line.links) {
    const rule = REWORD.get(t);
    if (rule) text = text.replace(...rule);
  }
  return text === line.text ? line : { ...line, text };
}

// A film summary sentence unfit for a party game (American
// Beauty's "infatuation with his daughter's attractive friend", Easy
// Rider's "drug deal", American Pie's pact). Horror and crime plots stay:
// the movies pin leads with a horror film (sources/tmdb.js).
export const FILM_UNFIT = wordsRule([
  'drug deals?', 'infatuat\\w*', 'virginity', 'sex(?:ual\\w*|y)?', 'rap(?:e|ed|es|ist|ists)', 'incest\\w*',
  'molest\\w*', 'p(?:a)?edophil\\w*', 'porn\\w*', 'prostitut\\w*', 'suicid\\w*', 'lolita', 'masochis\\w*',
]);
// A broadcast "hijacking" is a pirate signal on the air (the Max Headroom
// incident), so a mystery card may say it when it is about a
// broadcast; a hijacked plane stays out.
const HIJACK = wordsRule(['hijack\\w*']);
const BROADCAST = wordsRule(['broadcasts?', 'television', 'TV', 'signal intrusions?', 'pirate']);
const mysteryGrim = (text) => MYSTERY_GRIM.test(text) || (HIJACK.test(text) && !BROADCAST.test(text));
// A mystery card: its title and text, and the articles it links or is.
export const fitForMystery = ({ text, links }) => !mysteryGrim(text) && !links.some(isDenied);

// A release title with a swear word in it (rebuild review: 2019's "Norman
// F*** Rockwell!") stays off the music pin (sources/musicbrainz.js).
export const PROFANE = wordsRule(['fuck\\w*', 'motherfuck\\w*', 'shit\\w*', 'bitch\\w*', 'cunt\\w*', 'n[i1]gg\\w*']);
