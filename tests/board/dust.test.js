import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ageMatrix, dustFilter } from '../../src/board/dust-filter.js';
import { FRONT, PAPERS, TIMING, agingAt, dissolve, frontAt } from '../../src/board/dust.js';
import { BINS, erosionMap, goneAt, staggerFrom } from '../../src/board/erosion.js';
import { LIFE, dustColour, frontPixel, grainAt, grainsFor, spawn } from '../../src/board/particles.js';
import { createExitStage } from '../../src/scene/exit-stage.js';
import { installDom } from './fake-dom.js';
import { setupBoard } from './setup.js';

const seq = (n) => () => ((n = (n * 16807) % 2147483647) / 2147483647);

test('the erosion map: 0…1, the edges go first, and noise breaks the order (a ragged front, holes inside)', () => {
  const w = 200;
  const h = 140;
  const map = erosionMap(w, h, { seed: 7 });
  const v = [...map.values];
  assert.ok(Math.min(...v) < 1e-6 && Math.min(...v) >= 0);
  assert.ok(Math.max(...v) > 1 - 1e-6 && Math.max(...v) <= 1);
  const edge = (i) => {
    const c = i % map.cols;
    const r = (i - c) / map.cols;
    const x = (c + 0.5) * map.step;
    const y = (r + 0.5) * map.step;
    return Math.min(x, y, w - x, h - y);
  };
  const rim = v.filter((_, i) => edge(i) < 8);
  const middle = v.filter((_, i) => edge(i) > 50);
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  assert.ok(mean(rim) < mean(middle) - 0.3, 'eaten from the edges inward');
  // Not an ellipse: at the same distance from the edge, some pixels are
  // gone and some are kept, and holes open inside while nearer pixels stay.
  const t = 0.45;
  const ring = v.filter((_, i) => edge(i) > 20 && edge(i) < 24);
  assert.ok(ring.some((x) => x < t) && ring.some((x) => x >= t), 'the front is ragged');
  const hole = v.findIndex((x, i) => x < t && edge(i) > 30);
  const keptNearer = v.findIndex((x, i) => x >= t && edge(i) < 15);
  assert.ok(hole >= 0 && keptNearer >= 0, 'holes open inside behind a crumbly edge');
  // Seeds differ, and the share eaten only grows.
  assert.notDeepEqual([...erosionMap(w, h, { seed: 8 }).values].slice(0, 400), v.slice(0, 400));
  const shares = [0, 0.2, 0.4, 0.6, 0.8, 1.01].map((x) => goneAt(map, x));
  assert.deepEqual(shares, [...shares].sort((a, b) => a - b));
  assert.equal(shares.at(-1), 1);
  assert.equal(map.bins.length, BINS);
});

test('papers start one after another from the far corner toward the handset', () => {
  const corner = { x: 0, y: 0 };
  const starts = staggerFrom([{ x: 900, y: 600 }, { x: 10, y: 10 }, { x: 400, y: 300 }], corner, TIMING.spread);
  assert.ok(starts[1] < starts[2] && starts[2] < starts[0]);
  assert.equal(starts[0], TIMING.spread);
});

test('each paper ages first (150 ms), then crumbles; every paper is gone within the spec', () => {
  assert.equal(agingAt(0), 0);
  assert.equal(agingAt(TIMING.age), 1);
  assert.equal(frontAt(0), FRONT.from);
  assert.equal(frontAt(TIMING.age), FRONT.from, 'no crumbling while it ages');
  assert.ok(frontAt(TIMING.age + 300) > 0.2);
  assert.ok(frontAt(TIMING.age + TIMING.crumble) > 1);
  assert.ok(TIMING.spread + TIMING.age + TIMING.crumble <= 1200, 'the last paper is gone by 1200 ms');
  assert.ok(TIMING.done <= 1400);
});

test('the crumble filter thresholds the map, with a singe and a burnt rim; no radial gradients', () => {
  installDom();
  const fx = dustFilter({ id: 'd', width: 120, height: 80, href: 'data:,' });
  const tags = (n) => [n.tagName, ...n.children.flatMap((c) => (c.tagName ? tags(c) : []))];
  const all = tags(fx.filter);
  for (const t of ['FEIMAGE', 'FECOMPONENTTRANSFER', 'FECOLORMATRIX', 'FEFLOOD', 'FEMERGE']) assert.ok(all.includes(t), t);
  const funcs = fx.filter.querySelectorAll('feFuncA');
  const before = funcs.map((f) => f.getAttribute('intercept'));
  fx.set(0.5, 1);
  const after = funcs.map((f) => f.getAttribute('intercept'));
  assert.ok(after.every((x, i) => Number(x) < Number(before[i])), 'the front moves');
  assert.ok(Number(after[1]) < Number(after[0]), 'the rim sits just ahead of what is kept');
  assert.equal(ageMatrix(0), '1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0');
  assert.notEqual(ageMatrix(1), ageMatrix(0));
  const low = dustFilter({ id: 'l', width: 120, height: 80, href: 'data:,', low: true });
  assert.ok(!tags(low.filter).includes('FEFLOOD') && !tags(low.filter).includes('FECOLORMATRIX'), 'low power: threshold only');
  const css = readFileSync(new URL('../../src/board/motion.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /radial-gradient\(closest-side/);
});

test('grains: born where the front just passed, 1–3 px, they fall, drift and fade; counts are capped', () => {
  const map = erosionMap(100, 100, { seed: 3 });
  const rand = seq(11);
  for (let k = 0; k < 50; k++) {
    const p = frontPixel(map, 0.4, 0.45, rand);
    const c = Math.floor(p.x / map.step);
    const r = Math.floor(p.y / map.step);
    const value = map.values[r * map.cols + c];
    assert.ok(value >= 0.4 - 1 / BINS && value <= 0.45 + 1 / BINS, `front pixel ${value}`);
  }
  const g = spawn({ x: 10, y: 10 }, ['#fff'], 0, seq(5));
  assert.ok(g.size >= 1 && g.size <= 3);
  assert.ok(g.life >= LIFE[0] && g.life <= LIFE[1]);
  const later = grainAt(g, g.life * 0.8);
  assert.ok(later.y > 10 && later.alpha < 0.5, 'falls and fades');
  assert.equal(grainAt(g, g.life), null);
  assert.equal(grainsFor(0, 1, 1e6), 160);
  assert.equal(dustColour('paper receipt'), '#f1ebdd');
});

function paperBoard(doc) {
  const root = doc.createElement('div');
  const board = doc.createElement('main');
  board.className = 'board';
  board.rect = { left: 0, top: 0, width: 1000, height: 700 };
  root.append(board);
  const papers = [[800, 500], [20, 20], [400, 300]].map(([left, top], i) => {
    const slot = doc.createElement('li');
    const p = doc.createElement('div');
    p.className = i === 2 ? 'paper receipt' : 'paper';
    p.rect = { left, top, width: 120, height: 90 };
    slot.append(p);
    board.append(slot);
    return p;
  });
  const tack = doc.createElement('span');
  tack.className = 'tack';
  board.append(tack);
  doc.body.append(root);
  return { root, papers, tack };
}

test('dissolve (full): a filter per paper, the far corner first, grains on one canvas, all cleaned up', async () => {
  const { doc } = installDom();
  const { root, papers, tack } = paperBoard(doc);
  let clock = 0;
  const frames = [];
  const waits = [];
  let release;
  const done = dissolve({
    root, raf: (fn) => frames.push(fn), now: () => clock, rand: seq(9), toImage: () => 'data:,',
    wait: (ms) => (waits.push(ms), ms === TIMING.done ? new Promise((r) => (release = r)) : Promise.resolve()),
  });
  const step = (ms) => {
    clock += ms;
    frames.shift()?.();
  };
  step(16);
  assert.match(papers[1].style.filter ?? '', /^url\(#dust-/, 'the corner paper starts first');
  assert.ok(!papers[0].style.filter, 'the far paper waits its turn');
  for (let i = 0; i < 25; i++) step(16);
  assert.ok(papers.every((p) => /^url\(#dust-/.test(p.style.filter)), 'every paper is crumbling');
  for (let i = 0; i < 55; i++) step(16); // past 1200 ms
  assert.ok(papers.every((p) => p.style.opacity === '0' && p.style.filter === ''), 'gone papers drop their filters');
  assert.equal(tack.style.filter, undefined, 'tacks never crumble');
  const canvas = root.querySelector('canvas');
  assert.ok(canvas.drawn.length > 50, 'dust is drawn');
  assert.ok(canvas.drawn.every(([, , w]) => w >= 1 && w <= 3));
  assert.equal(root.querySelectorAll('filter').length, 3);
  release();
  await done;
  assert.deepEqual(waits, [TIMING.fadeAt, TIMING.done]);
  assert.equal(root.querySelector('canvas'), null);
  assert.equal(root.querySelector('svg'), null);
  assert.ok(papers.every((p) => p.style.filter === '' && p.style.opacity === ''));
});

test('dissolve (low power): the noise threshold alone, no grains', async () => {
  const { doc } = installDom();
  const { root, papers } = paperBoard(doc);
  const frames = [];
  let clock = 0;
  dissolve({ root, low: true, limit: 0, raf: (fn) => frames.push(fn), now: () => clock, toImage: () => 'data:,', wait: () => new Promise(() => {}) });
  for (let i = 0; i < 40; i++) {
    clock += 16;
    frames.shift()?.();
  }
  assert.equal(root.querySelector('canvas'), null);
  assert.ok(papers.every((p) => /^url\(/.test(p.style.filter)));
  assert.equal(root.querySelector('feFlood'), null);
});

test('dissolve (reduced): papers fade out in 400 ms, no filters, no grains', async () => {
  const { doc } = installDom();
  const { root } = paperBoard(doc);
  const waits = [];
  await dissolve({ root, reduced: true, wait: (ms) => (waits.push(ms), Promise.resolve()), raf: () => assert.fail('no frames') });
  assert.deepEqual(waits, [400]);
  assert.equal(doc.running[0].options.duration, 400);
  assert.equal(root.querySelector('svg'), null);
});

test('on the board: papers crumble, never tacks, the thread, the note or the handset', async () => {
  const s = await setupBoard();
  await s.drain();
  const papers = s.board.root.querySelectorAll(PAPERS);
  assert.ok(papers.length >= 10);
  assert.ok(papers.every((p) => !p.closest('.tack, .thread, .dont, .room-btn')));
});

test('dissolve() is the S09 hook: the board crumbles, then unmounts', async () => {
  const s = await setupBoard({ reduced: true });
  await s.drain();
  const gone = s.board.dissolve();
  s.win.runTimers();
  await gone;
  assert.equal(s.doc.body.querySelector('.board-scene'), null);
});

test("S09's Dial Another Year reaches the board: the exit stage's dust() calls dissolve()", () => {
  const { doc } = installDom();
  doc.getElementById = () => doc.createElement('div');
  let dissolved = 0;
  const stage = createExitStage({ board: () => ({ dissolve: () => dissolved++ }), clock: { now: () => 0, add() {} } });
  stage.dust();
  assert.equal(dissolved, 1);
  createExitStage({ clock: { now: () => 0, add() {} } }).dust(); // no board: nothing happens
});
