// What kind of story a dated line of a Wikipedia year article tells, for
// the events pin's ranking (wikipedia.js `pick`).
// Each rule reads the line's text; WAR reads its linked titles too. No I/O
// here, so every rule is unit-tested.
const words = (terms, flags = 'i') => new RegExp(`\\b(?:${terms.join('|')})\\b`, flags);

// Pop culture a party knows: films, TV, songs, shows, games, toys, fads,
// the big sports finals, contests and festivals, a new gadget or service.
// These lead the pin (1955's jazz-only music and minor
// treaties, 1999's millennium night left out).
const CULTURE_WORDS = words([
  'films?', 'movies?', 'premier(?:e|es|ed)', 'debut(?:s|ed)?', 'television', 'TV', 'sitcom', 'soap opera',
  'cartoons?', 'animated', 'animation', 'quiz', 'game shows?', 'broadcasts?', 'songs?', 'singers?',
  'concerts?', 'festival', 'Song Contest', 'Academy Awards', 'Oscars?', 'Grammy', 'theme park', 'Disneyland',
  'World Cup', 'Olympics?', 'Olympic Games', 'Super Bowl', 'World Series', 'Tour de France', 'FA Cup',
  'Wimbledon', 'WrestleMania', 'Champions League', 'video games?', 'Nintendo', 'PlayStation', 'Pokémon',
  'comics?', 'novel', 'toys?', 'Barbie', 'LEGO', 'restaurant', 'McDonald\'s', 'Coca-Cola', 'celebrations?',
  'iPad', 'iPhone', 'iPod', 'Instagram', 'Facebook', 'YouTube', 'Twitter', 'Napster', 'Beatles',
  'rock and roll', 'Elvis', 'Star Wars', 'Hollywood',
]);
// A song recorded or released by name: 'Little Richard records "Tutti Frutti"'.
const SONG = /\b(?:records|recorded|releases|released)\s+["“]/i;
export const CULTURE = { test: (text) => CULTURE_WORDS.test(text) || SONG.test(text) };

// Dry administration: an organisation, treaty or summit, a transfer of
// territory, a new district or office (the Cocos Islands
// transfer, the Andean Pact, the OIC, West Irian's Act of Free Choice, ECO,
// SAARC, David Steel as Presiding Officer, Pudong airport, the Russian
// district reshuffle). They go last on the pin.
export const DRY = words([
  '(?:is|are|was|were) (?:established|founded|formed|created|inaugurated|dissolved)', 'treaty', 'pacts?',
  'accords?', 'agreements?', 'charter', 'protocol', 'conventions?', '(?:enters|comes) into (?:force|effect)',
  'becomes effective', 'summit', 'conference', 'declaration', 'transferred',
  'annex(?:es|ed)', 'presiding officer', 'speaker', 'act of free choice', 'federal district', 'decree',
  'secretariat', 'merge(?:s|d)?', 'privati[sz](?:e|es|ed|ation)', 'airport', 'tunnel', 'subway',
]).source;
const ORGANISATION = words(['Organi[sz]ation', 'Association', 'Cooperation', 'Federation'], '');
export const isDry = (line) => new RegExp(DRY, 'i').test(line.text) || ORGANISATION.test(line.text);

// A war or combat story, a coup or a leader fleeing (1999's
// three war stories; 1969's Hamburger Hill and Days of Rage; 2010's
// Yeonpyeong shelling and Kyrgyz revolution). The pin keeps one at most.
export const WAR = words([
  'wars?', 'warfare', 'battles?', 'air ?strikes?', 'shot down', 'shoots? down', 'shell(?:s|ed|ing)',
  'bombard\\w*', 'clash(?:es)?', 'troops', 'military', 'soldiers', 'army', 'navy', 'peacekeep\\w*',
  'forces', 'invad\\w*', 'invasion', 'offensive', 'siege', 'guerrillas?', 'National Guard', 'coups?',
  'coup d\'état', 'fle(?:e|es|eing|d)', 'resistance campaign', 'insurgen\\w*', 'rebels?',
  'nuclear (?:tests?|devices?|weapons?|bombs?)', 'thermonuclear', 'ballistic missiles?',
]);
export const isWar = (line) => WAR.test(line.text) || line.links.some((t) => WAR.test(t));

// A single or an album is the music pin's (1985's "We Are the
// World" event repeated its music card): events and headlines leave it.
const RECORD = words(['albums?', '(?:charity|debut|hit|first|lead|new) singles?', 'single records?']);
export const isRecord = (line) => RECORD.test(line.text);
