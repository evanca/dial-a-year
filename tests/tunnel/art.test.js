import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seeded, canvas, grain, foxing, wrap, greek, dateline, MONTHS } from '../../src/tunnel/art-kit.js';
import { clipping, ticket, note } from '../../src/tunnel/art-paper.js';
import { photo } from '../../src/tunnel/art-photo.js';
import { wrapper } from '../../src/tunnel/art-wrapper.js';
import { sleeve, film, vhs } from '../../src/tunnel/art-media.js';
import { paint } from '../../src/tunnel/painters.js';
import { loadImage } from '../../src/tunnel/images.js';
import { captionAt, captionCueAt } from '../../src/tunnel/freeze.js';
import { tunnelCues } from '../../src/tunnel/sequence.js';
import { fakeCtx, withDocument } from './fake-canvas.js';

test('seeded: same seed, same run, values in [0,1), seed 0 still works', () => {
  const a = seeded(42);
  const b = seeded(42);
  const run = Array.from({ length: 20 }, () => a());
  assert.deepEqual(run, Array.from({ length: 20 }, () => b()));
  assert.ok(run.every((v) => v >= 0 && v < 1));
  assert.notDeepEqual(run, Array.from({ length: 20 }, seeded(43)));
  assert.ok(Number.isFinite(seeded(0)()));
});

test('dateline: full, month-only, year-only and empty dates', () => {
  assert.equal(dateline('1985-07-03'), 'Wednesday, July 3, 1985');
  assert.equal(dateline('1985-07'), 'July 1985');
  assert.equal(dateline('1985'), '1985');
  assert.equal(dateline(undefined), '');
  assert.equal(dateline('nonsense'), '');
  assert.equal(MONTHS.length, 12);
});

test('wrap: breaks on width, caps lines, returns the last baseline', () => {
  const ctx = fakeCtx();
  const end = wrap(ctx, 'aaaa bbbb cccc dddd', 0, 10, 40, 5);
  assert.equal(end, 25);
  assert.deepEqual(ctx.calls.filter((c) => c[0] === 'fillText').map((c) => c[1]), ['aaaa', 'bbbb', 'cccc', 'dddd']);
  const capped = fakeCtx();
  wrap(capped, 'aa bb cc dd ee ff', 0, 0, 10, 1, 2);
  assert.equal(capped.calls.filter((c) => c[0] === 'fillText').length, 2);
  assert.equal(wrap(fakeCtx(), '', 0, 7, 40, 5), 7);
});

test('canvas, grain, foxing and greek touch the context', () => {
  withDocument((doc) => {
    const { c, ctx } = canvas(30, 20);
    assert.equal(c.width, 30);
    assert.equal(c.height, 20);
    assert.equal(doc.made.length, 1);
    grain(ctx, 2, 2, () => 1, 0.1);
    assert.ok(ctx.calls.some((x) => x[0] === 'putImageData'));
    const put = ctx.calls.find((x) => x[0] === 'putImageData')[1];
    assert.ok(put.data[0] > 128);
  });
  const f = fakeCtx();
  foxing(f, 100, 100, () => 0.5, undefined, 3);
  assert.equal(f.calls.filter((x) => x[0] === 'ellipse').length, 15);
  const g = fakeCtx();
  greek(g, 0, 0, 100, 30, () => 0.5, { lineH: 10 });
  assert.equal(g.calls.filter((x) => x[0] === 'fillRect').length, 3);
  const short = fakeCtx();
  greek(short, 0, 0, 100, 10, () => 0.05);
  assert.ok(short.calls.find((x) => x[0] === 'fillRect')[3] >= 1.5);
});

const rand = () => seeded(7);
const shape = (r) => {
  assert.ok(r.canvas && r.aspect > 0 && r.tear >= 0 && r.tear <= 1);
  assert.equal(r.aspect, r.canvas.width / r.canvas.height);
  return r;
};

test('paper painters return a canvas, aspect and tear', () => {
  withDocument(() => {
    const old = shape(clipping({ date: '1950-01-02', text: 'A long line of body text for the column', rand: rand(), aged: true }));
    assert.equal(old.tear, 1);
    shape(clipping({ date: '1990', text: 'x', rand: rand(), aged: false }));
    assert.equal(shape(ticket({ title: 'Some Film', year: 1965, rand: rand() })).tear, 0.35);
    shape(ticket({ title: 'Some Film', year: 1985, rand: rand() }));
    assert.equal(shape(note({ rand: rand() })).tear, 0.2);
  });
});

test('ticket stock colour changes at 1970', () => {
  withDocument(() => {
    const colourOf = (year) => {
      const r = ticket({ title: 't', year, rand: rand() });
      return r.canvas.ctx.calls.find((c) => c[0] === 'set' && c[1] === 'fillStyle')[2];
    };
    assert.notEqual(colourOf(1965), colourOf(1975));
  });
});

test('photo: instant from 1972 with a date stamp, gelatin before; image or abstract scene', () => {
  withDocument(() => {
    const instant = shape(photo({ img: null, date: '1985-07-03', year: 1985, rand: rand() }));
    assert.equal(instant.tear, 0.1);
    assert.ok(instant.canvas.ctx.calls.some((c) => c[0] === 'fillText' && c[1] === "Jul '85"));
    const gelatin = shape(photo({ img: null, date: '1950', year: 1950, rand: rand() }));
    assert.equal(gelatin.tear, 0.55);
    assert.ok(!gelatin.canvas.ctx.calls.some((c) => c[0] === 'fillText'));
    const withImg = shape(photo({ img: { width: 100, height: 50 }, date: '1985', year: 1985, rand: rand() }));
    assert.ok(withImg.canvas.ctx.calls.some((c) => c[0] === 'drawImage'));
    assert.ok(!instant.canvas.ctx.calls.some((c) => c[0] === 'drawImage'));
    assert.ok(instant.canvas.ctx.calls.some((c) => c[0] === 'stroke'), 'abstract scene draws branches');
    assert.ok(photo({ img: null, date: '1985', year: 1985, rand: rand() }).canvas.ctx.calls.some((c) => c[0] === 'fillText' && c[1] === "'85"));
  });
});

test('wrapper: a cut-out sweet in one of three colourways', () => {
  withDocument(() => {
    for (const v of [0, 0.4, 0.9]) assert.equal(shape(wrapper({ rand: () => v })).cutout, true);
  });
});

test('media painters: sleeve, film, vhs', () => {
  withDocument(() => {
    assert.equal(shape(sleeve({ title: 'Song', artist: 'Band', year: 1980, rand: rand() })).aspect, 1);
    const old = sleeve({ title: 'Song', artist: 'Band', year: 1950, rand: rand() });
    const newer = sleeve({ title: 'Song', artist: 'Band', year: 1980, rand: rand() });
    assert.notDeepEqual(old.canvas.ctx.calls.find((c) => c[0] === 'set'), newer.canvas.ctx.calls.find((c) => c[0] === 'set'));
    const f = shape(film({ title: 'a very long film title that is cut at twenty six', year: 1977, rand: rand() }));
    const text = f.canvas.ctx.calls.find((c) => c[0] === 'fillText')[1];
    assert.equal(text, `SAFETY FILM · 1977 · ${'A VERY LONG FILM TITLE THAT IS CUT AT TWENTY SIX'.slice(0, 26)}`);
    assert.ok(shape(vhs({ rand: rand() })).canvas.ctx.calls.some((c) => c[1] === 'HALLOWEEN 93'));
  });
});

test('paint: each kind goes to its painter; an unknown kind throws', () => {
  withDocument(() => {
    const base = { year: 1985, rand: rand(), img: null };
    for (const spec of [
      { kind: 'photo', date: '1985' }, { kind: 'clipping', date: '1985', text: 't' },
      { kind: 'sleeve', title: 't', artist: 'a' }, { kind: 'film', title: 't' }, { kind: 'ticket', title: 't' },
      { kind: 'note' }, { kind: 'vhs' }, { kind: 'wrapper' },
    ]) shape(paint(spec, base));
    assert.equal(paint({ kind: 'clipping', date: '1950', text: 't' }, { ...base, year: 1950 }).tear, 1);
    assert.throws(() => paint({ kind: 'hologram' }, base), /no painter for "hologram"/);
  });
});

test('loadImage: resolves the image, null on error, null at the deadline', async () => {
  class Ok { set src(v) { this.seen = v; queueMicrotask(() => this.onload()); } }
  class Bad { set src(v) { queueMicrotask(() => this.onerror()); } }
  class Never { set src(v) {} }
  const img = await loadImage('a.jpg', { Img: Ok });
  assert.equal(img.seen, 'a.jpg');
  assert.equal(img.decoding, 'async');
  assert.equal(await loadImage('b.jpg', { Img: Bad }), null);
  let fire;
  const timers = { setTimeout: (fn, ms) => { fire = fn; assert.equal(ms, 50); } };
  const p = loadImage('c.jpg', { Img: Never, deadline: 50, timers });
  fire();
  assert.equal(await p, null);
});

test('freeze: the caption the live run shows at that moment', () => {
  for (const reduced of [false, true]) {
    const cue = tunnelCues({ reduced }).find((c) => c.data?.caption);
    assert.ok(cue, 'a caption cue exists');
    assert.equal(captionCueAt(cue.at, { reduced }).id, cue.id);
    assert.equal(captionCueAt(cue.at + cue.data.duration, { reduced })?.id === cue.id, false);
    const shown = [];
    const captions = { show: (...a) => shown.push(a) };
    assert.equal(captionAt(cue.at + 1, { reduced, captions }).id, cue.id);
    assert.deepEqual(shown[0], [cue.id, cue.data.caption, 1e9]);
  }
  const shown = [];
  assert.equal(captionAt(-5, { captions: { show: () => shown.push(1) } }), null);
  assert.equal(shown.length, 0);
});
