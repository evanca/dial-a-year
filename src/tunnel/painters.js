// Spec kind → painter. One place, so the fragment system never needs to
// know how any paper is drawn.
import { clipping, note, ticket } from './art-paper.js';
import { wrapper } from './art-wrapper.js';
import { photo } from './art-photo.js';
import { film, sleeve, vhs } from './art-media.js';

export function paint(spec, { year, rand, img }) {
  switch (spec.kind) {
    case 'photo': return photo({ img, date: spec.date, year, rand });
    case 'clipping': return clipping({ date: spec.date, text: spec.text, rand, aged: year < 1965 });
    case 'sleeve': return sleeve({ title: spec.title, artist: spec.artist, year, rand });
    case 'film': return film({ title: spec.title, year, rand });
    case 'ticket': return ticket({ title: spec.title, year, rand });
    case 'note': return note({ rand });
    case 'vhs': return vhs({ rand });
    case 'wrapper': return wrapper({ rand });
    default: throw new Error(`tunnel: no painter for "${spec.kind}"`);
  }
}
