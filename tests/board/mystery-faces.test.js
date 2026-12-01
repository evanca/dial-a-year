// The mystery pin and the horror pick on the board, in all five
// skins, from the committed data: a reported UFO is a sighting photo, any
// other case a case file, both stamped so they read as reported; the
// year's horror film leads the movies face with its stamp. At most 15
// visible words, no gap words, and whole with no image.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COPY, MYSTERY, PINS } from '../../src/artifacts/copy.js';
import { byClass, findAll, textOf } from '../../src/artifacts/tree.js';
import { faceFor } from '../../src/board/faces.js';
import { MYSTERY_DECOR } from '../../src/board/faces-mystery.js';
import { SKINS } from '../../src/board/skin.js';
import { file } from '../year-data/fake-net.js';
import { gapsInText } from './gap-text.js';

const ready = { state: 'ready', kind: null, reason: null, card: {} };
const has = (tree, name) => findAll(tree, byClass(name)).length > 0;
// The words a reader sees: aria-hidden and visually hidden text left out.
function words(tree) {
  const out = [];
  (function visit(node) {
    if (typeof node === 'string' || typeof node === 'number') return out.push(...String(node).split(/\s+/));
    if (!Array.isArray(node)) return;
    if (typeof node[0] !== 'string') return node.forEach(visit);
    const props = node[1] ?? {};
    if (props['aria-hidden'] === 'true' || /\bsr-only\b/.test(props.className ?? '')) return;
    node.slice(2).forEach(visit);
  })(tree);
  return out.filter((w) => /[\p{L}\p{N}]/u.test(w));
}

// Each skin's own decade, with the years whose real files hold each kind
// (the 1980s have only sightings, so instant's case file is drawn from 1977).
const REAL = {
  faded: { ufo: 1947, mystery: 1955 },
  kodachrome: { ufo: 1969, mystery: 1977 },
  instant: { ufo: 1986, mystery: 1977 },
  mixtape: { ufo: 1994, mystery: 1990 },
  printout: { ufo: 2004, mystery: 2007 },
};
// A year's real mystery file, holding only the cards of one kind.
const only = (year, kind) => {
  const data = file(year, 'mystery');
  return { ...data, artifacts: data.artifacts.filter((a) => a.kind === kind) };
};
const face = (skin, year, data) => faceFor('mystery', skin, ready, { year, file: { data, items: {} } });

test('mystery: a sighting photo and a case file in every skin, stamped as reported, from real files', () => {
  assert.deepEqual(Object.keys(REAL).sort(), [...SKINS].sort());
  for (const skin of SKINS) {
    for (const kind of ['ufo', 'mystery']) {
      const year = REAL[skin][kind];
      const data = only(year, kind);
      assert.ok(data.artifacts.length > 0, `${year} has a ${kind}`);
      const tree = face(skin, year, data);
      const label = `${skin} ${kind} ${year}`;
      const object = kind === 'ufo' ? 'sighting' : 'casefile';
      assert.ok(has(tree, object) && has(tree, `${object}--${skin}`) && has(tree, 'paper'), label);
      assert.equal(textOf(findAll(tree, byClass('mystery-stamp'))[0]), MYSTERY[kind], `${label}: the stamp is read out`);
      assert.match(textOf(tree), new RegExp(MYSTERY_DECOR[skin][kind]), `${label}: the skin's label`);
      assert.ok(words(tree).length <= 15, `${label}: ${words(tree).length} words`);
      assert.ok(words(tree).join(' ').includes(data.artifacts[0].title.split(' ')[0]), `${label}: names the case`);
      assert.deepEqual(gapsInText(textOf(tree)), [], label);
      assert.equal(findAll(tree, ([tag]) => tag === 'img').length, 0, `${label}: drawn, not loaded`);
    }
  }
});

test('mystery: every committed card fits its face in every skin', () => {
  let checked = 0;
  for (let year = 1940; year <= 2025; year++) {
    let data;
    try { data = file(year, 'mystery'); } catch { continue; }
    for (const artifact of data.artifacts) {
      for (const skin of SKINS) {
        const tree = face(skin, year, { ...data, artifacts: [artifact] });
        assert.ok(words(tree).length <= 15, `${year} ${skin} ${artifact.id}: ${words(tree).length} words`);
        assert.ok(!textOf(tree).includes(COPY.sample), `${year} ${artifact.id}: real data`);
      }
      checked += 1;
    }
  }
  assert.ok(checked >= 50, `checked ${checked} cards`);
});

test('mystery: the loading face is the case file with the new teaser', () => {
  for (const skin of SKINS) {
    const tree = faceFor('mystery', skin, { state: 'loading' }, { year: 1969 });
    assert.ok(has(tree, 'casefile'), skin);
    assert.ok(textOf(tree).includes(PINS.mystery.sub), skin);
  }
  assert.equal(PINS.mystery.title, 'Unsolved mystery & UFOs');
});

// The launch years' horror picks, as the committed movies files have them.
const HORROR = {
  1955: 'Revenge of the Creature', 1969: 'The Oblong Box', 1985: "A Nightmare on Elm Street Part 2: Freddy's Revenge",
  1999: 'The Blair Witch Project', 2010: 'Saw 3D',
};

test('horror: every year leads with its horror pick, flagged, and only it', () => {
  for (const [year, title] of Object.entries(HORROR)) {
    const films = file(Number(year), 'movies').artifacts;
    assert.equal(films[0].title, title, year);
    assert.equal(films[0].horror, true, year);
    assert.ok(films.slice(1).every((f) => !f.horror), `${year}: one pick`);
    assert.equal(films.length, 10, `${year}: still ten films`);
  }
});

test('horror: the stamp is on the movies face in every skin, inside 15 words', () => {
  for (const skin of SKINS) {
    for (const year of [1955, 1969, 1985, 1999, 2010]) {
      const tree = faceFor('movies', skin, ready, { year, file: { data: file(year, 'movies'), items: {} } });
      const stamp = findAll(tree, byClass('horror-stamp'));
      assert.equal(stamp.length, 1, `${skin} ${year}`);
      assert.equal(textOf(stamp[0]), MYSTERY.horror);
      // Beside the paper, never inside it over its header.
      assert.equal(tree[1].className, 'horror');
      assert.equal(tree[2], stamp[0]);
      assert.match(tree.at(-1)[1].className, /\bpaper\b/);
      assert.equal(findAll(tree.at(-1), byClass('horror-stamp')).length, 0, `${skin} ${year}: not on the paper`);
      assert.ok(textOf(tree).includes(HORROR[year].split(':')[0].split(' ').slice(0, 2).join(' ')), `${skin} ${year}: the pick is the hero`);
      assert.ok(words(tree).length <= 15, `${skin} ${year}: ${words(tree).length} words`);
    }
  }
  const plain = { ...file(1985, 'movies'), artifacts: file(1985, 'movies').artifacts.slice(1) };
  for (const skin of SKINS) {
    const tree = faceFor('movies', skin, ready, { year: 1985, file: { data: plain, items: {} } });
    assert.equal(findAll(tree, byClass('horror-stamp')).length, 0, `${skin}: no pick, no stamp`);
  }
});

test('the horror and mystery styles exist for every skin and are loaded with the board', () => {
  const css = readFileSync(new URL('../../src/board/objects-mystery.css', import.meta.url), 'utf8');
  for (const skin of SKINS) {
    assert.match(css, new RegExp(`\\.sighting--${skin}\\b`), `sighting ${skin}`);
    assert.match(css, new RegExp(`\\.casefile--${skin}\\b`), `casefile ${skin}`);
  }
  // Down the left edge, below every skin's header band (at most 30 px).
  const stamp = /& \.horror-stamp \{([^}]*)\}/.exec(css)[1];
  assert.match(stamp, /writing-mode: vertical-rl/);
  assert.ok(Number(/top: (\d+)px/.exec(stamp)[1]) >= 30 && Number(/left: (-\d+)px/.exec(stamp)[1]) < 0);
  const page = readFileSync(new URL('../../app/main/index.html', import.meta.url), 'utf8');
  assert.match(page, /objects-mystery\.css/);
});
