// Exact strings for the artifact panel.
// Kept in one place so a test can check them character for
// character and a later catalog can take them over. There is no copy for a
// gap: a topic without data has no pin, and a lost photo or clip leaves no
// note.

export const TOPICS = ['music', 'news', 'movies', 'events', 'prices', 'people', 'mystery'];

export const PINS = {
  music: { title: 'The Sound of {year}', sub: 'Popular tracks, artists, and playable previews when available.' },
  news: { title: 'Headlines', sub: 'What was happening around the world?' },
  movies: { title: 'At the Cinema', sub: 'Movies released that year.' },
  events: { title: 'The World', sub: 'Important events and discoveries.' },
  prices: { title: 'The Price of Life', sub: 'What did things cost back then?' },
  people: { title: 'People & Culture', sub: 'Famous people, trends, and names.' },
  mystery: { title: 'Unsolved mystery & UFOs', sub: 'Reported sightings and cases no one has explained.' },
};

// Words drawn on the mystery and horror objects. The kind stamps
// are read out: they say a card is a report, not a fact.
export const MYSTERY = {
  ufo: 'Reported sighting',
  mystery: 'Unexplained',
  horror: 'Horror pick',
};

// Labels for the quality levels the player may see. `partial` has none: the
// level stays in the data (it still ranks a pin's quality) but is never shown.
export const QUALITY = {
  verified: 'Checked against two or more sources',
  'single-source': 'One source',
  sample: 'Sample data',
};

export const COPY = {
  mute: 'Mute',
  unmute: 'Unmute',
  close: 'Close',
  closeHint: 'Press Escape to close',
  loading: (year) => `Retrieving fragments of ${year}...`,
  sample: 'Sample · not real history',
  details: 'Details',
  front: 'Front',
  moreFrom: (title) => `More from ${title}`,
  newTab: '(opens in a new tab)',
  more: 'Read more',
  previewPlay: 'Play preview',
  previewStop: 'Stop preview',
  previewMuted: 'Unmute to play previews.',
  // On mystery and UFO cards: they are reports, not facts.
  mysteryNote: 'As reported at the time; never proven.',
  // The music panel's Spotify player bar (listen.js).
  listen: 'Listen',
  listenBar: 'Music player',
  listenRetry: 'Tap to try again',
  listenHold: (title) => `Play ${title}`,
  listenNow: (title) => `Now playing: ${title}`,
  listenCued: (title) => `Ready to play: ${title}`,
  listenFrame: (title) => `Spotify player: ${title}`,
  // Spotify cover art on music cards: the cover link, which opens the Spotify page in a new tab.
  spotify: 'Spotify',
  coverLink: (title) => `Cover of ${title}, on Spotify (opens in a new tab)`,
  // The footnote under price cards while the reference year is partial.
  // `months` is 'Jan–Sep', or 'Jan' for one month.
  priceFootnote: (year, months) => `* ${year} = average of ${months} ${year}, the months published so far (BLS)`,
  // Its short form at the foot of the board's prices face, shown on phone
  // only, where the footnote has no room.
  priceNote: (months) => `*${months} avg`,
};
