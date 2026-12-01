// What drifts past: the year's own artifacts where the
// archive has them, original abstraction where it does not. Pure: the
// loading (with its deadlines and validation) is prepare.js's.

// Only public-domain and CC0 images may fly: a moving fragment cannot show
// a credit line, which CC BY and CC BY-SA require. Anything else, or no
// licence at all, stays on the board with its credit.
export const flyable = (license) => /^(public domain|pd|cc0)\b/i.test(String(license ?? '').trim());

const first = (list, n) => (Array.isArray(list) ? list.slice(0, n) : []);
const titleOf = (a) => String(a?.title ?? '').split(' — ')[0];
const artistOf = (a) => String(a?.title ?? '').split(' — ')[1] ?? a?.facts?.find((f) => f.label === 'Artist')?.value ?? '';

// Every fragment the year can offer, in a fixed order; the tier's count
// takes the first N after an interleave, so even the low tier gets a mix.
// `items` is the media index's parsed manifest (src/artifacts/media.js),
// which keeps each `license`.
export function fragmentSpecs({ year, data = {}, items = {} }) {
  // Portraits first: a face reads as a photograph at a glance; an event's
  // image is often a logo or a map.
  const photos = [...first(data.people, 12), ...first(data.events, 12)]
    .filter((a) => items[a.id] && flyable(items[a.id].license))
    .map((a) => ({ kind: 'photo', src: items[a.id].file, date: a.date, id: a.id }));
  const kinds = {
    photo: photos.length ? photos : [0, 1, 2].map((i) => ({ kind: 'photo', src: null, date: String(year), id: `abstract-${i}` })),
    clipping: first(data.events, 6).map((a) => ({ kind: 'clipping', date: a.date, text: a.summary ?? a.title, id: a.id })),
    sleeve: first(data.music, 5).map((a) => ({ kind: 'sleeve', title: titleOf(a), artist: artistOf(a), id: a.id })),
    film: first(data.movies, 3).map((a) => ({ kind: 'film', title: titleOf(a), id: a.id })),
    ticket: first((data.movies ?? []).slice(3), 3).map((a) => ({ kind: 'ticket', title: titleOf(a), id: a.id })),
    room: [{ kind: 'note', id: 'room-note' }, { kind: 'vhs', id: 'room-vhs' }, { kind: 'wrapper', id: 'room-wrapper-a' }, { kind: 'wrapper', id: 'room-wrapper-b' }],
  };
  // Nothing arrived for a topic: abstract stand-ins keep the mix.
  if (!kinds.clipping.length) kinds.clipping = [0, 1].map((i) => ({ kind: 'clipping', date: String(year), text: '', id: `abstract-clip-${i}` }));
  if (!kinds.sleeve.length) kinds.sleeve = [{ kind: 'sleeve', title: '', artist: '', id: 'abstract-sleeve' }];
  if (!kinds.film.length) kinds.film = [{ kind: 'film', title: '', id: 'abstract-film' }];
  const order = ['photo', 'clipping', 'sleeve', 'room', 'photo', 'film', 'clipping', 'ticket', 'photo', 'sleeve', 'room'];
  const out = [];
  const seen = new Set();
  for (let round = 0; out.length < 40 && round < 12; round++) {
    let added = false;
    for (const k of order) {
      const next = kinds[k].find((s) => !seen.has(s.id));
      if (!next) continue;
      seen.add(next.id);
      out.push(next);
      added = true;
    }
    if (!added) break;
  }
  return out;
}
