// One face per topic per skin, picked from the
// topic's state in the year data: the ready face, or
// the loading face until the file is in hand. Topics with no data never get
// here; the board leaves their pins off (presence.js). Pure trees.
import { COPY } from '../artifacts/copy.js';
import { heroOf } from './face-parts.js';
import * as faded from './faces-faded.js';
import * as instant from './faces-instant.js';
import * as kodachrome from './faces-kodachrome.js';
import * as mixtape from './faces-mixtape.js';
import { mysteryFace, withHorror } from './faces-mystery.js';
import * as printout from './faces-printout.js';
import { clipping, telegram } from './faces-shared.js';
import { loadingFace } from './faces-state.js';

const READY = {
  instant: { music: instant.cassette, movies: instant.vhs, events: instant.snapshot, people: instant.pile, prices: instant.receipt, news: clipping, mystery: mysteryFace('instant') },
  faded: { music: faded.sleeve78, movies: faded.ticket, events: telegram, people: faded.prints, prices: faded.shiptag, news: clipping, mystery: mysteryFace('faded') },
  kodachrome: { music: kodachrome.lp, movies: kodachrome.drivein, events: kodachrome.postcard, people: kodachrome.prints, prices: kodachrome.coupon, news: kodachrome.frontpage, mystery: mysteryFace('kodachrome') },
  mixtape: { music: mixtape.jewel, movies: mixtape.clamshell, events: mixtape.fax, people: mixtape.dprints, prices: mixtape.dotmatrix, news: mixtape.marked, mystery: mysteryFace('mixtape') },
  printout: { music: printout.cdr, movies: printout.dvd, events: printout.webprint, people: printout.inkjets, prices: printout.order, news: printout.article, mystery: mysteryFace('printout') },
};

// The ready face, with the sample stamp when nothing in it is real.
export function readyFace(topic, skin, { data, items, year, quality = null }) {
  const hero = heroOf(data, items, year);
  if (!hero.artifact) return null;
  const face = READY[skin][topic](hero);
  const tree = topic === 'movies' ? withHorror(hero.artifact, face) : face;
  if (quality === 'sample') {
    const paper = tree[1].className.includes('paper') ? tree : tree.at(-1);
    paper.push(['p', { className: 'stamp' }, COPY.sample]);
  }
  return tree;
}

// `t` is state.topics[topic]; `file` is { data, items } once the topic's
// file and the year's image list are loaded.
export function faceFor(topic, skin, t, { year, file = null }) {
  if (t?.state === 'ready' && file) return readyFace(topic, skin, { ...file, year, quality: t.card?.quality?.level }) ?? loadingFace(topic, skin);
  return loadingFace(topic, skin);
}

// Which pins open the panel: loading and ready.
export const opens = (t) => t?.state === 'loading' || t?.state === 'ready';
