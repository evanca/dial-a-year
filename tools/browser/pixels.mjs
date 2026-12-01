// Pixel measurements on decoded screenshots (png.mjs) for the accessibility
// audit: WCAG relative luminance and contrast, the
// focus-ring change between two shots of the same box, and the luminance
// grid the flash checks read (tests/browser/a11y/flashes.mjs).

// sRGB 0–255 → linear light, as WCAG's relative luminance defines it.
const LINEAR = Float64Array.from({ length: 256 }, (_, v) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

export const luminance = (r, g, b) => 0.2126 * LINEAR[r] + 0.7152 * LINEAR[g] + 0.0722 * LINEAR[b];
export const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

// Two shots of the same box, before and after focus. Returns the pixels
// that changed and the contrast between their two states: what the focus
// indicator adds (WCAG 1.4.11 and 2.4.7). `minDelta` ignores noise (dither,
// a flicker of the room behind). Boxes of different sizes (a control that
// moved by a pixel) are compared over the area they share.
export function focusChange(before, after, { minDelta = 24 } = {}) {
  const ratios = [];
  const width = Math.min(before.width, after.width);
  const height = Math.min(before.height, after.height);
  const b = before.data;
  const a = after.data;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * before.width + x) * 4;
      const j = (y * after.width + x) * 4;
      const d = Math.abs(b[i] - a[j]) + Math.abs(b[i + 1] - a[j + 1]) + Math.abs(b[i + 2] - a[j + 2]);
      if (d >= minDelta) ratios.push(contrast(luminance(b[i], b[i + 1], b[i + 2]), luminance(a[j], a[j + 1], a[j + 2])));
    }
  }
  ratios.sort((a, b) => b - a);
  // The ring's own pixels: the best-contrast 2 CSS px line around the box
  // is far more than 20 pixels, so the 20th best stands for it.
  const ring = ratios[Math.min(19, ratios.length - 1)] ?? 1;
  return { changed: ratios.length, ring: Number(ring.toFixed(2)) };
}

// Text contrast against the real background under it: `bg` is the box
// with the text made transparent. Returns the contrast of `color`
// (r, g, b) against the background under the text: the 5th percentile of
// the worst pixels, so paper grain and antialiased edges of neighbours do
// not decide it, while a light patch the text crosses still does.
export function textContrast(bg, [r, g, b]) {
  const text = luminance(r, g, b);
  const ratios = [];
  for (let i = 0; i < bg.data.length; i += 4) {
    ratios.push(contrast(text, luminance(bg.data[i], bg.data[i + 1], bg.data[i + 2])));
  }
  ratios.sort((x, y) => x - y);
  return Number((ratios[Math.floor(ratios.length * 0.05)] ?? 21).toFixed(2));
}

// A frame as a grid of `cell`-px squares: each cell's mean relative
// luminance and its mean saturated-red value (WCAG's red flash: pixels with
// R/(R+G+B) ≥ 0.8 count (R−G−B)×320, on 0–1 sRGB values; others 0).
export function luminanceGrid({ width, height, data }, cell = 32) {
  const cols = Math.floor(width / cell);
  const rows = Math.floor(height / cell);
  const lum = new Float64Array(cols * rows);
  const red = new Float64Array(cols * rows);
  let total = 0;
  for (let y = 0; y < rows * cell; y++) {
    for (let x = 0; x < cols * cell; x++) {
      const i = (y * width + x) * 4;
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      const l = luminance(r, g, b);
      const k = Math.floor(y / cell) * cols + Math.floor(x / cell);
      lum[k] += l;
      total += l;
      const sum = r + g + b;
      if (sum > 0 && r / sum >= 0.8) red[k] += Math.max(0, (r - g - b) / 255) * 320;
    }
  }
  const n = cell * cell;
  for (let k = 0; k < lum.length; k++) {
    lum[k] /= n;
    red[k] /= n;
  }
  return { cols, rows, lum, red, mean: total / (cols * rows * n) };
}

// The mean of every window of w×h cells, for one channel of a grid.
function windowMeans(grid, channel, w, h) {
  const out = [];
  for (let y = 0; y + h <= grid.rows; y++) {
    for (let x = 0; x + w <= grid.cols; x++) {
      let s = 0;
      for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) s += grid[channel][(y + dy) * grid.cols + x + dx];
      out.push(s / (w * h));
    }
  }
  return out;
}

// The opposing transitions in one series of (time, value): turning points
// whose swing is at least `threshold` (and, for luminance, whose darker
// side is under 0.8). Returns the times at which each flash (a pair of
// opposing transitions) completes.
function flashTimes(times, values, threshold, darkLimit) {
  const turns = [{ t: times[0], v: values[0] }];
  for (let i = 1; i < values.length; i++) {
    const last = turns[turns.length - 1];
    const prev = turns.length > 1 ? turns[turns.length - 2] : null;
    const rising = prev ? last.v > prev.v : null;
    if (prev && ((rising && values[i] >= last.v) || (!rising && values[i] <= last.v))) turns[turns.length - 1] = { t: times[i], v: values[i] };
    else if (values[i] !== last.v) turns.push({ t: times[i], v: values[i] });
  }
  const transitions = [];
  for (let i = 1; i < turns.length; i++) {
    const swing = Math.abs(turns[i].v - turns[i - 1].v);
    const darker = Math.min(turns[i].v, turns[i - 1].v);
    if (swing >= threshold && darker < darkLimit) transitions.push(turns[i].t);
  }
  const flashes = [];
  for (let i = 1; i < transitions.length; i += 2) flashes.push(transitions[i]);
  return flashes;
}

// The most flashes inside any 1 s.
function perSecond(flashes) {
  let most = 0;
  for (let i = 0; i < flashes.length; i++) {
    let n = 0;
    for (let j = i; j < flashes.length && flashes[j] - flashes[i] < 1000; j++) n++;
    most = Math.max(most, n);
  }
  return most;
}

// WCAG 2.3.1 on a sequence of frames: `frames` are { t, grid } in time
// order, `rest` the grid of the room at rest. The 10° field of view is a
// 341×256 px area on a 1024×768 screen, so windows are that many cells
// at `scale` CSS px per screen px. Returns the frame-mean rise over rest
// (the room's limit is 10%), the largest luminance and red swing in
// any window, and the most general and red flashes in any second.
export function flashReport(frames, rest, { cell = 32, scale = 1 } = {}) {
  const w = Math.max(1, Math.round(341 * scale / cell));
  const h = Math.max(1, Math.round(256 * scale / cell));
  const times = frames.map((f) => f.t);
  const series = (channel) => {
    const per = frames.map((f) => windowMeans(f.grid, channel, w, h));
    return per[0].map((_, k) => per.map((p) => p[k]));
  };
  const lum = series('lum');
  const red = series('red');
  const swing = (s) => Math.max(...s.map((v) => Math.max(...v) - Math.min(...v)));
  const most = (all, threshold, dark) => Math.max(0, ...all.map((v) => perSecond(flashTimes(times, v, threshold, dark))));
  const means = frames.map((f) => f.grid.mean);
  return {
    frames: frames.length,
    restMean: Number(rest.mean.toFixed(4)),
    peakRise: Number((Math.max(...means) / rest.mean - 1).toFixed(4)),
    lumSwing: Number(swing(lum).toFixed(4)),
    redSwing: Number(swing(red).toFixed(2)),
    flashesPerSecond: most(lum, 0.1, 0.8),
    redFlashesPerSecond: most(red, 20, Infinity),
  };
}
