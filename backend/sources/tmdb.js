// Films first released in the year, from TMDB: discover by
// primary release year, most-voted first, then one details call per film
// for its country, director and leading cast. The year's horror pick (one
// or two more discovers, genre 27; see topHorror) leads, flagged `horror`;
// a year with none leads with its top film. TMDB is the only source, so
// cards are `single-source`. Posters are kept as a URL plus rights for the
// mirrored-image step; the client never loads them from TMDB.
// Auth: TMDB_READ_ACCESS_TOKEN as a Bearer header, else TMDB_API_KEY.
import { optionalKey, requireKey } from '../env.js';
import { optional } from './optional.js';
import { FILM_DENY, FILM_UNFIT } from './headline/tone.js';
import { clip, crossCheck, inYear } from './quality.js';
import { clipAtClause, sentences } from './text-cut.js';

export const PICK = 10;
const API = 'https://api.themoviedb.org/3';
// The notice TMDB's API Terms of Use §3 require (assets/licenses.md, "Film
// data (TMDB)"); the same words as TMDB_NOTICE in src/settings/credits-text.js.
export const NOTICE = 'This website uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.';
export const POSTER_RIGHTS = 'Poster © its studio or rights holder, via TMDB; credit TMDB, non-commercial use only.';
const POSTER = '^/[A-Za-z0-9_-]{1,80}\\.(jpg|png)$';

const text = (maxLength) => ({ type: 'string', maxLength });
const date = { type: 'string', pattern: '^(\\d{4}-\\d{2}-\\d{2})?$' };

export const discoverSchema = {
  type: 'object',
  required: ['results'],
  properties: {
    results: {
      type: 'array',
      maxItems: 100,
      items: {
        type: 'object',
        required: ['id', 'title'],
        properties: {
          id: { type: 'integer', minimum: 1 },
          title: text(500),
          release_date: date,
          overview: text(5000),
          // null when TMDB has no poster: no type, so only a string is checked.
          poster_path: { pattern: POSTER },
          vote_count: { type: 'integer', minimum: 0 },
          genre_ids: { type: 'array', maxItems: 20, items: { type: 'integer', minimum: 1 } },
          popularity: { type: 'number', minimum: 0 },
          original_language: { type: 'string', pattern: '^[a-z]{2,3}$' },
        },
      },
    },
  },
};

// A blockbuster lists over a thousand crew; the 8 MB body cap still holds.
const names = { type: 'array', maxItems: 5000, items: { type: 'object', required: ['name'], properties: { name: text(500), job: text(200) } } };
export const detailsSchema = {
  type: 'object',
  required: ['id'],
  properties: {
    id: { type: 'integer', minimum: 1 },
    origin_country: { type: 'array', maxItems: 20, items: { type: 'string', pattern: '^[A-Z]{2}$' } },
    runtime: { type: 'integer', minimum: 0, maximum: 2000 },
    credits: { type: 'object', properties: { cast: names, crew: names } },
  },
};

// Request auth from .env.local: { headers } with the read token, or { params }
// with the v3 key. Neither is ever written to a URL in data/ or a log line.
export function tmdbAuth(read = optionalKey, need = requireKey) {
  const token = read('TMDB_READ_ACCESS_TOKEN');
  if (token) return { headers: { Authorization: `Bearer ${token}` }, params: {} };
  return { headers: {}, params: { api_key: need('TMDB_API_KEY') } };
}

const url = (path, params) => `${API}${path}?${new URLSearchParams(params)}`;

// TMDB's Horror genre: the year's most-voted horror film leads the pin.
export const HORROR = 27;

async function discover(tmdb, year, auth, ctx, { genre = null, origin = null } = {}) {
  const { data, fetchedAt } = await tmdb.request({
    url: url('/discover/movie', {
      ...auth.params, primary_release_year: String(year), sort_by: 'vote_count.desc',
      include_adult: 'false', include_video: 'false', language: 'en-US', page: '1',
      ...(genre && { with_genres: String(genre) }),
      ...(origin && { with_origin_country: origin }),
    }),
    headers: auth.headers, schema: discoverSchema, ...ctx,
  });
  return { films: data.results, fetchedAt };
}

// A film whose votes nobody looks at any more: popularity under a fifth of
// the page's median (1985's "Return": 2,702 votes, popularity 0.7, against
// a median of 7.1). Its votes are not a sign that players know it.
function stale(films) {
  const pops = films.map((f) => f.popularity).filter((p) => typeof p === 'number').sort((a, b) => a - b);
  if (!pops.length) return () => false;
  const median = pops[Math.floor(pops.length / 2)];
  return (f) => typeof f.popularity === 'number' && f.popularity < median / 5;
}

// The year's horror pick from one discover page (most votes first): the
// most-voted film of the year whose primary genre is Horror (its first
// genre id, so "Black Swan", a drama-thriller tagged horror, does not
// lead), else the most-voted horror-tagged one; stale films left out.
// Null when there is none.
export function topHorror(films, year) {
  const isStale = stale(films);
  const fresh = films.filter((f) => inYear(f.release_date, year) && !isStale(f) && fitFilm(f));
  const most = (list) => list.reduce((best, f) => (!best || (f.vote_count ?? 0) > (best.vote_count ?? 0) ? f : best), null);
  return most(fresh.filter((f) => f.genre_ids?.[0] === HORROR)) ?? most(fresh);
}

// US films first, so the pick is one a US audience knows
// (1969's Czech "The Cremator"); a year with no US horror film takes the
// most-voted from anywhere. Null when the year has none, or when the calls
// fail: the pin then leads with the top film, as before, and says nothing.
async function horrorPick(tmdb, year, auth, ctx, log) {
  for (const origin of ['US', null]) {
    const found = await optional(discover(tmdb, year, auth, ctx, { genre: HORROR, origin }), { films: [] },
      { log, source: 'tmdb', ...ctx, what: 'horror' });
    const pick = topHorror(found.films, year);
    if (pick) return pick;
  }
  return null;
}

// The horror pick first, flagged, then the year's other films in their
// order, still PICK films in all.
export function leadWithHorror(chosen, horror) {
  if (!horror) return chosen.map((film) => ({ film, horror: false }));
  const rest = chosen.filter((f) => f.id !== horror.id).map((film) => ({ film, horror: false }));
  return [{ film: horror, horror: true }, ...rest].slice(0, PICK);
}

const details = (tmdb, id, auth, ctx) => tmdb.request({
  url: url(`/movie/${id}`, { ...auth.params, append_to_response: 'credits', language: 'en-US' }),
  headers: auth.headers, schema: detailsSchema, ...ctx,
}).then((r) => r.data);

// The card's line: the overview's first sentence, and the next one too when
// the first is a teaser under SHORT characters ("Charlie's got
// a 'job' to do."). Cut at a sentence or clause, never at an abbreviation
// ("U.S. Marshal"). Null when that line is unfit for a party game
// (FILM_UNFIT): the film is then left out of the pin, since a later
// sentence only follows on from it ("To motivate themselves, they …"). An
// empty overview gives '' (the card says when the film came out).
const SHORT = 60;
export function oneLine(overview) {
  const [first, next] = sentences(overview);
  if (!first) return '';
  const line = first.length < SHORT && next ? `${first} ${next}` : first;
  return FILM_UNFIT.test(line) ? null : clipAtClause(line, 300);
}
// A reviewed film (FILM_DENY) is left out like an unfit line.
export const fitFilm = (film) => !FILM_DENY.has(film.id) && oneLine(film.overview) !== null;

// The year's films from one discover page (most votes first): up to PICK
// fit ones first released in the year, stale ones left out as for the
// horror pick (1985's "Return" was the pin's tenth film).
export function pickFilms(films, year, log = () => {}) {
  const isStale = stale(films);
  const chosen = [];
  for (const film of films) {
    if (!inYear(film.release_date, year)) {
      log({ source: 'tmdb', year, topic: 'movies', kind: 'wrong-year', detail: String(film.id) });
      continue;
    }
    if (chosen.length < PICK && !isStale(film) && fitFilm(film)) chosen.push(film);
  }
  return chosen;
}

function artifact(film, info, fetchedAt, horror) {
  const { quality, date: day } = crossCheck(film.release_date, null);
  const page = `https://www.themoviedb.org/movie/${film.id}`;
  const country = info?.origin_country?.[0];
  const director = info?.credits?.crew?.find((c) => c.job === 'Director')?.name;
  const cast = (info?.credits?.cast ?? []).slice(0, 3).map((c) => c.name).join(', ');
  const facts = [{ label: 'Released', value: day }];
  if (director) facts.push({ label: 'Director', value: clip(director, 400) });
  if (cast) facts.push({ label: 'Starring', value: clip(cast, 400) });
  if (country) facts.push({ label: 'Country', value: country });
  const source = { title: clip(`${film.title} – TMDB`, 400), url: page, publisher: 'TMDB', license: NOTICE, retrievedAt: fetchedAt };
  return {
    id: `tmdb-${film.id}`,
    category: 'movies',
    ...(horror && { horror: true }),
    title: clip(film.title, 140),
    summary: oneLine(film.overview) || `A film first released on ${day}.`,
    quality,
    date: day,
    ...(country && { country }),
    facts,
    ...(film.poster_path && {
      media: [{
        url: `https://image.tmdb.org/t/p/w500${film.poster_path}`,
        alt: clip(`Poster for ${film.title}`, 400),
        rights: POSTER_RIGHTS,
        source,
      }],
    }),
    externalUrl: page,
    sources: [source],
  };
}

export function createTmdbSource({ tmdb, log = () => {}, auth = () => tmdbAuth() }) {
  return {
    id: 'tmdb',
    topics: ['movies'],
    async fetchYear(year, { signal } = {}) {
      const ctx = { year, topic: 'movies', signal };
      const keys = auth();
      const { films, fetchedAt } = await discover(tmdb, year, keys, ctx);
      const chosen = pickFilms(films, year, log);
      // No films is an honest gap (`missing`), not a failure.
      if (!chosen.length) {
        log({ source: 'tmdb', year, topic: 'movies', kind: 'empty' });
        return [];
      }
      const lineup = leadWithHorror(chosen, await horrorPick(tmdb, year, keys, ctx, log));
      const infos = [];
      for (const { film } of lineup) {
        infos.push(await optional(details(tmdb, film.id, keys, ctx), null, { log, source: 'tmdb', ...ctx, what: 'details' }));
      }
      return lineup.map(({ film, horror }, i) => artifact(film, infos[i], fetchedAt, horror));
    },
  };
}
