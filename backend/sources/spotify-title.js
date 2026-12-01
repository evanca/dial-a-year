// Does a title Spotify gives (oEmbed's `title`) name the card's own song or
// album? Spotify adds edition notes to titles: "Abbey Road
// (Remastered 2009)", "Heartbreak Hotel - 2002 Remaster", "Telephone (feat.
// Beyoncé)". Those are the same recording or album and are stripped. A note
// that names another version (live, remix, edit, karaoke, a cover, a demo,
// an instrumental, a re-recording) or anything else ("Love You Til Tuesday
// version") is not: the titles then differ, unless the card's own title has
// that note too.

// A note that leaves the recording or album the same.
const SAME = /\b(re-?master(ed)?|explicit|pa version|music from the (motion picture|film)|deluxe|edition|expanded|anniversary|reissue|bonus|mono|stereo|(single|album|original|lp|45) version|original (album )?mix|soundtrack|cast (album|recording))\b|^(feat|featuring|ft|with)\b/i;
// A note that makes it another version, whatever else it says.
const OTHER = /\b(live|remix|karaoke|instrumental|acoustic|demo|cover|tribute|re-?record(ed|ing)?|edit|session|rehearsal|sped up|slowed|made famous|in the style)\b/i;

// The last note: "(…)" or "[…]" at the end, or " - …" after the title.
const NOTE = /\s*(?:[([]([^()[\]]*)[)\]]|\s-\s([^-()[\]]+))\s*$/;

// Titles compared on letters and digits only: case, accents, quotes,
// dashes, ellipses and "&" for "and" aside.
export const titleKey = (s) => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// A title made of symbols only (Ed Sheeran's "=") is compared as written.
const keyOf = (s) => titleKey(s) || String(s ?? '').normalize('NFKC').trim();

// True when Spotify's title is the card's: equal as written, or equal once
// Spotify's edition notes are stripped, last first. Reaching another
// version's note first means no match.
export function sameTitle(cardTitle, spotifyTitle) {
  const want = keyOf(cardTitle);
  if (!want) return false;
  let rest = String(spotifyTitle ?? '');
  for (;;) {
    if (keyOf(rest) === want) return true;
    const m = NOTE.exec(rest);
    if (!m || m.index === 0) return false;
    const note = (m[1] ?? m[2]).trim();
    if (OTHER.test(note) || !SAME.test(note)) return false;
    rest = rest.slice(0, m.index);
  }
}

// The song a card names: a single's A-side ("Maybellene / Wee Wee Hours").
export const songOf = (title) => String(title ?? '').split(' / ')[0].trim();
