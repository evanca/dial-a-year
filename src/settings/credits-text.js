// The Credits section of the Settings dialog: exact strings, kept
// in one place so a test can check them. Every line matches what the game
// ships; the evidence and the required-versus-voluntary split are in
// assets/licenses.md. Links: https on CREDIT_HOSTS (credits.js), or a file
// the site serves. Rendered by credits.js with textContent only.

// TMDB API Terms of Use §3 (https://www.themoviedb.org/api-terms-of-use,
// last updated 2023-10-20, checked 2026-11-04): this notice, placed
// prominently, plus the TMDB logo, less prominent than the game's own marks.
export const TMDB_NOTICE = 'This website uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.';
export const TMDB_LOGO = { src: '/public/assets/credits/tmdb-logo.svg', alt: 'The Movie Database (TMDB)' };

// Spotify's Widget Terms ask sites to tell visitors about its cookies.
export const SPOTIFY_NOTE = 'The music player loads from Spotify when you open a year’s music; Spotify may then set its own cookies.';
// Album covers load from Spotify's image server, which sets no
// cookie; each cover links to its page on Spotify.
export const SPOTIFY_COVERS = 'Album covers on music cards: Spotify, shown from Spotify’s image server and linked to Spotify.';

// The handprint haunt's hooded figure and hand are cut from a
// picture the project's owner supplied; credited here once, nowhere else.
export const WINDOW_HAUNT_ART = 'The hooded figure and the hand at the window: artwork supplied for this game by its creator.';
// The lava face's frames are cut from sprite frames the project's
// owner supplied; credited here once, nowhere else.
export const LAVA_FACE_ART = 'The screaming face in the lava lamp: artwork supplied for this game by its creator.';

const font = (name, copyright, licence, file) => ({
  text: `${name}, ${copyright.replace(/\.$/, '')}. ${licence}.`,
  links: [{ label: 'Licence text', href: `/public/assets/fonts/${file}` }],
});
const OFL = 'SIL Open Font License 1.1';
const APACHE = 'Apache License 2.0';

export const CREDITS = [
  {
    heading: 'Music',
    items: [
      { text: 'Entering the Room, Corkboard Ambient, Retro Cosmic Tunnel, Reversed Caller Motif, Warning Tension and the horror stingers: generated with Suno on a paid plan.' },
      { text: `Song previews on music cards: Spotify. ${SPOTIFY_NOTE}` },
      { text: SPOTIFY_COVERS },
    ],
  },
  {
    heading: 'Sound',
    items: [
      { text: 'Voices: generated with Gemini text-to-speech on Google Cloud.' },
      { text: 'Sound effects and two Operator lines: generated with ElevenLabs.', links: [{ label: 'elevenlabs.io', href: 'https://elevenlabs.io/' }] },
      { text: 'Paper, phone, pin, switch and creak sounds: Kenney, CC0 1.0; credit given voluntarily.', links: [{ label: 'kenney.nl', href: 'https://kenney.nl/' }] },
      { text: 'Rain, rotary dial and page-turn sounds: Freesound contributors, CC0 1.0; credit given voluntarily.', links: [{ label: 'freesound.org', href: 'https://freesound.org/' }] },
    ],
  },
  {
    heading: 'Images',
    items: [
      { text: 'Images from Wikimedia Commons and Wikipedia. Each image shows its author and licence beside it.', links: [{ label: 'Wikimedia Commons', href: 'https://commons.wikimedia.org/' }] },
      { text: WINDOW_HAUNT_ART },
      { text: LAVA_FACE_ART },
      { text: 'The creature in the TV: artwork supplied for this game by its creator.' },
    ],
  },
  {
    heading: 'Facts and data',
    items: [
      { text: 'Events, people, mysteries and UFO reports: Wikipedia contributors (CC BY-SA 4.0) and Wikidata (CC0).', links: [{ label: 'Wikipedia', href: 'https://www.wikipedia.org/' }, { label: 'Wikidata', href: 'https://www.wikidata.org/' }] },
      { text: 'Music releases: MusicBrainz.', links: [{ label: 'musicbrainz.org', href: 'https://musicbrainz.org/' }] },
      { text: 'Prices: U.S. Bureau of Labor Statistics.', links: [{ label: 'bls.gov', href: 'https://www.bls.gov/' }] },
      { text: 'Big Mac prices: The Economist’s Big Mac index, CC BY 4.0.', links: [{ label: 'Source data', href: 'https://github.com/TheEconomist/big-mac-data' }, { label: 'CC BY 4.0', href: 'https://creativecommons.org/licenses/by/4.0/' }] },
      { logo: TMDB_LOGO, text: `Films: ${TMDB_NOTICE}`, links: [{ label: 'themoviedb.org', href: 'https://www.themoviedb.org/' }] },
    ],
  },
  {
    heading: 'Fonts',
    items: [
      font('IM Fell English SC', '© Igino Marini', OFL, 'im-fell-english-sc/OFL.txt'),
      font('Rock Salt', '© 2010 Font Diner, Inc DBA Sideshow', APACHE, 'rock-salt/LICENSE.txt'),
      font('Special Elite', '© 2010 Brian J. Bonislawsky DBA Astigmatic (AOETI)', APACHE, 'special-elite/LICENSE.txt'),
      font('Atkinson Hyperlegible', '© 2020 Braille Institute of America, Inc.', OFL, 'atkinson-hyperlegible/OFL.txt'),
      font('Cormorant Garamond', '© 2015 The Cormorant Project Authors', OFL, 'cormorant-garamond/OFL.txt'),
      font('Cormorant Infant', '© 2015 The Cormorant Project Authors', OFL, 'cormorant-infant/OFL.txt'),
      font('Courier Prime', '© 2015 The Courier Prime Project Authors', OFL, 'courier-prime/OFL.txt'),
    ],
  },
  {
    heading: 'Software',
    items: [{ text: 'three.js, © 2010–2024 three.js authors.', links: [{ label: 'MIT License', href: '/vendor/three/LICENSE' }] }],
  },
  {
    heading: 'Privacy',
    items: [
      { text: 'Your settings are saved in this browser only (localStorage). The lines the Operator has already said are remembered for this tab only (sessionStorage) and are gone when you close it.' },
      { text: 'There is no analytics, no tracking and no account.' },
      { text: 'Spotify’s player loads only when you open a year’s music.' },
      { text: 'A birthday link holds the name and the chosen message, and a gift link from the title card also holds the birth date. They sit in the link itself, so anyone you send it to can read them.' },
    ],
  },
  {
    heading: 'Thank you',
    items: [{ text: 'Thank you to the photographers, archivists, sound designers and open-data volunteers whose work let the past pick up the phone.' }],
  },
];
