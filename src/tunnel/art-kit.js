// Small helpers shared by the fragment painters: a seeded random, a canvas,
// paper grain and wrapped type. Painters draw original artwork only; real
// data reaches them as plain strings (titles, dates) and cleared images.

export function seeded(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    s ^= s >>> 13;
    return (s >>> 0) / 4294967296;
  };
}

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext('2d') };
}

// Speckle and fibre over the whole canvas, multiplied in.
export function grain(ctx, w, h, rand, amount = 0.08) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * 255 * amount;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

// Uneven stain blotches: overlapping low-alpha ellipses with ragged size.
export function foxing(ctx, w, h, rand, color = 'rgba(120,70,30,0.07)', count = 9) {
  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h;
    for (let k = 0; k < 5; k++) {
      ctx.beginPath();
      ctx.ellipse(x + (rand() - 0.5) * 18, y + (rand() - 0.5) * 18, 4 + rand() * 16, 3 + rand() * 12, rand() * 3, 0, 7);
      ctx.fill();
    }
  }
  ctx.restore();
}

// Word-wrapped text in a box; returns the last baseline.
export function wrap(ctx, text, x, y, width, lineHeight, maxLines = 6) {
  const words = String(text).split(/\s+/);
  let line = '';
  let lines = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > width && line) {
      ctx.fillText(line, x, y);
      y += lineHeight;
      line = word;
      if (++lines >= maxLines - 1) break;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, y);
  return y;
}

// Greeked column lines: shapes of type, never words.
export function greek(ctx, x, y, w, h, rand, { lineH = 7, ink = 'rgba(40,30,22,0.55)' } = {}) {
  ctx.fillStyle = ink;
  for (let yy = y; yy < y + h; yy += lineH) {
    const len = rand() < 0.12 ? w * (0.3 + rand() * 0.4) : w * (0.88 + rand() * 0.12);
    ctx.fillRect(x, yy, len, Math.max(1.5, lineH * 0.42));
  }
}

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// "Wednesday, July 3, 1985" from "1985-07-03"; partial dates stay partial.
export function dateline(iso) {
  const [y, m, d] = String(iso ?? '').split('-').map(Number);
  if (!y) return '';
  if (!m) return String(y);
  if (!d) return `${MONTHS[m - 1]} ${y}`;
  const day = DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${day}, ${MONTHS[m - 1]} ${d}, ${y}`;
}
