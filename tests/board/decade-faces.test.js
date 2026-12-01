// The kodachrome, mixtape and printout skins, from
// the real data/1969, 1975, 1999 and 2010 files: every topic's face in its
// skin's object, at most 15 visible words, no gap words, and every photo
// face whole with no image (an empty manifest) and with the mirrored ones.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COPY } from '../../src/artifacts/copy.js';
import { byClass, findAll, textOf } from '../../src/artifacts/tree.js';
import { peeks, printerName } from '../../src/board/face-parts.js';
import { faceFor } from '../../src/board/faces.js';
import { OBJECTS } from '../../src/board/faces-state.js';
import { burnDate } from '../../src/board/faces-mixtape.js';
import { printUrl } from '../../src/board/faces-printout.js';
import { imageFor } from '../../src/artifacts/media.js';
import { file } from '../year-data/fake-net.js';
import { gapsInText } from './gap-text.js';
import { manifest } from './setup.js';

const ALL = ['music', 'news', 'movies', 'events', 'prices', 'people', 'mystery'];
const YEARS = { 1969: 'kodachrome', 1975: 'kodachrome', 1999: 'mixtape', 2010: 'printout' };
// The topics a year's index lists: 1999 and 2010 have no famous mystery.
const topicsOf = (year) => {
  const listed = new Set(file(Number(year), 'index').topics.map((t) => t.topic));
  return ALL.filter((t) => listed.has(t));
};
const ready = (card = {}) => ({ state: 'ready', kind: null, reason: null, card });
const has = (tree, name) => findAll(tree, byClass(name)).length > 0;
const face = (topic, skin, year, items = manifest(year), card = {}) =>
  faceFor(topic, skin, ready(card), { year, file: { data: file(year, topic), items } });

// The words a reader sees: decorative (aria-hidden) and visually hidden
// text left out, and only tokens with a letter or a digit ("=" is not a
// word). `skip` leaves out what one layout hides.
function words(tree, skip = () => false) {
  const out = [];
  (function visit(node) {
    if (typeof node === 'string' || typeof node === 'number') return out.push(...String(node).split(/\s+/));
    if (!Array.isArray(node)) return;
    if (typeof node[0] !== 'string') return node.forEach(visit);
    const props = node[1] ?? {};
    if (props['aria-hidden'] === 'true' || /\bsr-only\b/.test(props.className ?? '') || skip(props.className ?? '')) return;
    node.slice(2).forEach(visit);
  })(tree);
  return out.filter((w) => /[\p{L}\p{N}]/u.test(w));
}
// Wide: the footnote explains "2026*", so the face's short form is hidden.
const wide = (tree) => words(tree, (c) => /\bprice-note\b/.test(c));
// Phone: the short form shows, and the order summary drops its second item.
const phone = (tree) => words(tree, (c) => /\border__row--wide\b/.test(c));

test('every topic but mystery has data in the four draft years, so every face is drawn from real files', () => {
  for (const year of Object.keys(YEARS)) {
    assert.deepEqual(topicsOf(year).filter((t) => t !== 'mystery'), ALL.slice(0, 6), year);
    for (const topic of topicsOf(year)) assert.ok(file(Number(year), topic).artifacts.length > 0, `${year} ${topic}`);
  }
  assert.deepEqual(['1969', '1975', '1999', '2010'].map((y) => topicsOf(y).includes('mystery')), [true, true, false, false]);
});

test('each topic is its skin\'s object, with at most 15 visible words, and no gap words', () => {
  for (const [y, skin] of Object.entries(YEARS)) {
    const year = Number(y);
    for (const topic of topicsOf(year)) {
      const tree = face(topic, skin, year);
      const label = `${year} ${skin} ${topic}`;
      // A reported UFO is a sighting photo; the loading shell is the case file.
      const object = topic === 'mystery' && has(tree, 'sighting') ? 'sighting' : OBJECTS[skin][topic];
      assert.ok(has(tree, object), `${label}: ${object}`);
      assert.ok(has(tree, 'paper'), label);
      assert.ok(wide(tree).length <= 15, `${label}: ${wide(tree).length} words wide`);
      assert.ok(phone(tree).length <= 15, `${label}: ${phone(tree).length} words on phone`);
      assert.ok(wide(tree).length > 0, `${label} shows its artifact`);
      assert.deepEqual(gapsInText(textOf(tree)), [], label);
      assert.ok(!textOf(tree).includes(COPY.sample), `${label}: real data has no stamp`);
    }
  }
});

test('with no mirrored image, photo faces show the no-photo print (monogram on the hero), and no <img> is drawn', () => {
  const photos = { kodachrome: 'k-print__photo', mixtape: 'dprint__photo', printout: 'inkjet__photo' };
  for (const [y, skin] of Object.entries(YEARS)) {
    const year = Number(y);
    // No manifest items: 1969, 1999 and 2010 have mirrored images.
    // Spotify cover art and its logo and TMDB film posters are not mirrored images.
    const mirrored = ([tag, p]) => tag === 'img' && p.className !== 'spotify-logo'
      && !/^https:\/\/(?:i\.scdn\.co|image\.tmdb\.org)\//.test(String(p.src));
    for (const topic of topicsOf(year)) assert.equal(findAll(face(topic, skin, year, {}), mirrored).length, 0, `${year} ${topic}`);
    const people = face('people', skin, year, {});
    const frames = findAll(people, byClass(photos[skin]));
    assert.equal(frames.length, 3, `${year}: the hero and two prints peeking out under it`);
    assert.ok(frames.every((f) => has([f], 'no-photo')), `${year}: no-photo prints`);
    assert.equal(findAll(frames, byClass('no-photo__mark')).length, 1, `${year}: the hero's monogram only`);
    assert.ok(findAll(people, byClass('stack__under')).every(([, p]) => p['aria-hidden'] === 'true'));
  }
});

test('with mirrored images the decade prints show them: the hero with its alt, the ones under it decorative', () => {
  const items = manifest(1985);
  for (const skin of ['kodachrome', 'mixtape', 'printout']) {
    const imgs = findAll(face('people', skin, 1985, items), ([tag]) => tag === 'img');
    assert.ok(imgs.length >= 2 && imgs.length <= 3, skin);
    assert.ok(imgs.at(-1)[1].alt, `${skin}: the hero has its alt`);
    assert.ok(imgs.slice(0, -1).every(([, p]) => p.alt === ''), `${skin}: under-photos are decorative`);
  }
});

test('kodachrome: LP, drive-in ticket (horror pick first), postcard, coupon, Instamatic print and front page', () => {
  assert.match(textOf(face('music', 'kodachrome', 1969)), /^Abbey Road The Beatles 26 Sep 1969$/);
  assert.equal(textOf(face('movies', 'kodachrome', 1969)), 'Horror pick DRIVE-IN The Oblong Box 11 Jun 1969 ADMIT ONE CAR');
  assert.equal(textOf(face('prices', 'kodachrome', 1969)), 'COUPON $1 in 1969 = $9.06 in 2026* US city average *Jan–Sep avg');
  assert.match(textOf(face('people', 'kodachrome', 1969)), /^Dwight D\. Eisenhower † 28 Mar 1969$/);
  const news = face('news', 'kodachrome', 1969);
  assert.ok(has(news, 'frontpage__mast') && has(news, 'frontpage__head'));
  assert.match(textOf(news), /^16 Jan 1969 First Successful Docking of Two Crewed Spacecraft$/);
  const events = face('events', 'kodachrome', 1969);
  assert.equal(textOf(events), '29 Mar 1969 The Eurovision Song Contest 1969 is held in Madrid, and results in…', 'twelve words; the rest is on the back');
});

test('mixtape: jewel case, clamshell (horror pick first), fax, dot-matrix printout, disposable print, highlighted clipping', () => {
  assert.match(textOf(face('music', 'mixtape', 1999)), /^…Baby One More Time Britney Spears 12 Jan 1999$/);
  assert.equal(textOf(face('movies', 'mixtape', 1999)), 'Horror pick The Blair Witch Project 14 Jul 1999 BE KIND');
  assert.equal(textOf(face('events', 'mixtape', 1999, {})), '1 Jan 1999 P.01 The euro currency is established, and the European Central Bank assumes full…');
  assert.equal(textOf(face('prices', 'mixtape', 1999)), '$1 in 1999 = $1.99 in 2026* Eggs/dz $0.96 Bread/lb $0.89 US city average *Jan–Sep avg');
  const people = face('people', 'mixtape', 1999);
  assert.match(textOf(people), /^'99 3 7 Stanley Kubrick † 7 Mar 1999$/);
  assert.ok(findAll(people, byClass('dprint__stamp')).every(([, p]) => p['aria-hidden'] === 'true'), 'the burnt-in date is decorative');
  const news = face('news', 'mixtape', 1999);
  assert.ok(has(news, 'clipping__mark'));
  assert.match(textOf(news), /^3 Jan 1999 The Mars Polar Lander Launched by NASA$/);
});

test('printout: CD-R, DVD case (horror pick first), printed web page, order summary, inkjet print, news article', () => {
  assert.equal(textOf(face('music', 'printout', 2010)), 'A Thousand Suns Linkin Park 8 Sep 2010');
  assert.equal(textOf(face('movies', 'printout', 2010)), 'Horror pick Saw 3D 22 Oct 2010');
  assert.equal(textOf(face('events', 'printout', 2010)), "12 Jan 2010 A 7.0-magnitude earthquake occurs in Haiti, devastating the nation's capital, Port-au-Prince en.wikipedia.org/wiki/2010");
  const order = face('prices', 'printout', 2010);
  assert.equal(textOf(order), 'Order summary $1 in 2010 = $1.52 in 2026* Eggs, dozen $1.66 Bread, lb $1.37 US city average *Jan–Sep avg');
  assert.equal(wide(order).length, 15);
  assert.ok(phone(order).length <= 15 && phone(order).includes('*Jan–Sep'));
  assert.match(textOf(face('people', 'printout', 2010)), /^José Saramago † 18 Jun 2010$/);
  const news = face('news', 'printout', 2010);
  assert.ok(has(news, 'webprint--news'));
  assert.equal(textOf(news), 'Honduras Withdraws from ALBA 15 Jan 2010 en.wikipedia.org/wiki/2010');
});

test('the sample stamp lands on the paper of every decade face, piles included', () => {
  for (const [y, skin] of Object.entries(YEARS)) {
    for (const topic of topicsOf(y)) {
      const tree = face(topic, skin, Number(y), {}, { quality: { level: 'sample' } });
      const paper = tree[1].className.includes('paper') ? tree : tree.at(-1);
      assert.ok(paper[1].className.includes('paper') && textOf(paper).includes(COPY.sample), `${y} ${topic}`);
    }
  }
});

test('small parts: the burnt-in date, printer item names, the print footer URL and the pile', () => {
  assert.equal(burnDate('1999-03-07'), "'99 3 7");
  assert.equal(burnDate('1999-11'), "'99 11");
  assert.equal(burnDate('1999'), "'99");
  assert.equal(burnDate(null), null);
  assert.equal(printerName('A dozen eggs'), 'Eggs/dz');
  assert.equal(printerName('A gallon of gas'), 'Gas/gal');
  assert.equal(printerName('A pound of white bread'), 'Bread/lb');
  assert.equal(printerName('Rent'), 'Rent');
  assert.equal(printUrl({ sources: [{ url: 'https://en.wikipedia.org/wiki/2010' }] }), 'en.wikipedia.org/wiki/2010');
  assert.equal(printUrl({ sources: [{ url: 'https://en.wikipedia.org/wiki/Caf%C3%A9' }] }), 'en.wikipedia.org/wiki/Café');
  assert.equal(printUrl({ sources: [{ url: 'javascript:alert(1)' }] }), null);
  assert.equal(printUrl({}), null);
  const img = { src: 'a.jpg', alt: 'A' };
  assert.deepEqual(peeks({ others: [img], artifacts: [1, 2, 3, 4] }), [img, null]);
  assert.deepEqual(peeks({ others: [], artifacts: [1, 2] }), [null], 'one other artifact: one print under');
  assert.deepEqual(peeks({ others: [], artifacts: [1] }), [], 'a lone artifact: no pile');
});

// The film's poster on the video case (mixtape clamshell, printout DVD): the
// panel hero's own TMDB image, decorative, inside the drawn cover box; the
// case, its label, date and sticker stay. No poster: the drawn cover, no <img>.
test('the clamshell and the DVD case show the film poster the panel hero shows, else the drawn cover', () => {
  const cases = [[1999, 'mixtape', 'clamshell__cover', 'Horror pick The Blair Witch Project 14 Jul 1999 BE KIND'], [2010, 'printout', 'dvd__poster', 'Horror pick Saw 3D 22 Oct 2010']];
  for (const [year, skin, box, text] of cases) {
    const data = file(year, 'movies');
    const tree = face('movies', skin, year);
    const [cover] = findAll(tree, byClass(box));
    const imgs = findAll([cover], ([tag]) => tag === 'img');
    assert.equal(imgs.length, 1, `${skin}: one poster`);
    assert.equal(imgs[0][1].src, imageFor(data.artifacts[0], manifest(year), year).src, `${skin}: the panel hero's URL`);
    assert.match(imgs[0][1].src, /^https:\/\/image\.tmdb\.org\/t\/p\/w500\//);
    assert.equal(imgs[0][1].alt, '');
    assert.equal(cover[1]['aria-hidden'], 'true');
    assert.equal(cover[1]['data-lost'], 'art', `${skin}: a failed load keeps the drawn cover`);
    assert.equal(textOf(tree), text, `${skin}: the words are unchanged`);

    const bare = { ...data, artifacts: data.artifacts.map((a) => ({ ...a, media: [] })) };
    const drawn = faceFor('movies', skin, ready(), { year, file: { data: bare, items: {} } });
    assert.equal(findAll(drawn, ([tag]) => tag === 'img').length, 0, `${skin}: no poster, no <img>`);
    assert.equal(textOf(drawn), text, `${skin}: no gap words`);
  }
  assert.ok(has(face('movies', 'mixtape', 1999), 'clamshell__rewind'), 'BE KIND stays');
});
