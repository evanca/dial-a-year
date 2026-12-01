// The pixel measurements behind the accessibility audit
// (tools/browser/png.mjs, tools/browser/pixels.mjs): a PNG decodes to the
// pixels written into it, contrast follows WCAG, and the flash count tells
// three flashes a second from four.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { decodePng } from '../../tools/browser/png.mjs';
import { contrast, flashReport, focusChange, luminance, luminanceGrid } from '../../tools/browser/pixels.mjs';

function chunk(type, body) {
  const out = Buffer.alloc(12 + body.length);
  out.writeUInt32BE(body.length, 0);
  out.write(type, 4, 'ascii');
  body.copy(out, 8);
  return out; // the CRC is not checked by the decoder
}

// An RGB PNG whose rows use filters 0–4 in turn, so each is decoded.
function png(width, height, pixel) {
  const rows = [];
  for (let y = 0; y < height; y++) {
    const filter = y % 5;
    const raw = [];
    for (let x = 0; x < width; x++) raw.push(...pixel(x, y));
    const line = raw.map((v, i) => {
      const a = i >= 3 ? raw[i - 3] : 0;
      const prev = y > 0 ? [] : null;
      if (prev) for (let x = 0; x < width; x++) prev.push(...pixel(x, y - 1));
      const b = prev ? prev[i] : 0;
      const c = prev && i >= 3 ? prev[i - 3] : 0;
      const p = a + b - c;
      const pr = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
      const predict = [0, a, b, (a + b) >> 1, pr][filter];
      return (v - predict + 256) & 255;
    });
    rows.push(Buffer.from([filter, ...line]));
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0)),
  ]);
}

const solid = (width, height, rgb) => {
  const data = Buffer.alloc(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set([...rgb, 255], i);
  return { width, height, data };
};

test('a PNG decodes to its pixels through every row filter', () => {
  const pixel = (x, y) => [(x * 37 + y * 11) & 255, (x * 5 + y * 91) & 255, (x * y * 13) & 255];
  const image = decodePng(png(7, 10, pixel));
  assert.equal(image.width, 7);
  assert.equal(image.height, 10);
  for (let y = 0; y < 10; y++) {
    for (let x = 0; x < 7; x++) {
      const i = (y * 7 + x) * 4;
      assert.deepEqual([...image.data.subarray(i, i + 4)], [...pixel(x, y), 255], `pixel ${x},${y}`);
    }
  }
});

test('contrast follows WCAG: black on white is 21:1, #767676 on white about 4.5:1', () => {
  assert.equal(contrast(luminance(0, 0, 0), luminance(255, 255, 255)), 21);
  assert.ok(Math.abs(contrast(luminance(118, 118, 118), luminance(255, 255, 255)) - 4.54) < 0.01);
});

test('a focus ring shows as changed pixels with its contrast against what was there', () => {
  const before = solid(10, 10, [20, 20, 30]);
  const after = solid(10, 10, [20, 20, 30]);
  for (let x = 0; x < 10; x++) after.data.set([185, 156, 255, 255], x * 4);
  for (let x = 0; x < 10; x++) after.data.set([185, 156, 255, 255], (90 + x) * 4);
  const change = focusChange(before, after);
  assert.equal(change.changed, 20);
  assert.ok(change.ring > 7);
  assert.deepEqual(focusChange(before, solid(10, 10, [20, 20, 30])), { changed: 0, ring: 1 });
});

test('four dark-bright swings in a second are four flashes; three are within the limit', () => {
  const dark = luminanceGrid(solid(1024, 768, [10, 10, 10]));
  const bright = luminanceGrid(solid(1024, 768, [200, 200, 200]));
  const swing = (n) => Array.from({ length: n * 2 + 1 }, (_, i) => ({ t: i * (900 / (n * 2)), grid: i % 2 ? bright : dark }));
  assert.equal(flashReport(swing(3), dark).flashesPerSecond, 3);
  assert.equal(flashReport(swing(4), dark).flashesPerSecond, 4);
  const dim = luminanceGrid(solid(1024, 768, [30, 30, 30]));
  const small = flashReport([{ t: 0, grid: dark }, { t: 100, grid: dim }, { t: 200, grid: dark }], dark);
  assert.equal(small.flashesPerSecond, 0, 'a swing under 0.1 in luminance is no flash');
  assert.ok(small.peakRise > 0);
});

test('a saturated red swing counts as a red flash', () => {
  const dark = luminanceGrid(solid(1024, 768, [0, 0, 0]));
  const red = luminanceGrid(solid(1024, 768, [200, 0, 0]));
  const frames = [0, 1, 2, 3, 4].map((i) => ({ t: i * 100, grid: i % 2 ? red : dark }));
  assert.equal(flashReport(frames, dark).redFlashesPerSecond, 2);
});
