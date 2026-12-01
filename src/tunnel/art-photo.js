// Photo fragments: an instant print (1970s on) or a deckle-edged gelatin
// print (before), holding either a cleared archive image of the year
// (public domain only: a fragment in flight cannot carry a credit line) or
// an original abstract scene when there is none.
import { MONTHS, canvas, foxing, grain } from './art-kit.js';

// An original, abstract night scene: a gabled roof line and bare branches
// against a sky band, soft-focus and grainy. No people, no real place.
function abstractScene(ctx, x, y, w, h, rand, warm) {
  const sky = ctx.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, warm ? '#3a2a40' : '#4a4a4a');
  sky.addColorStop(0.62, warm ? '#8a5a52' : '#8f8a80');
  sky.addColorStop(1, '#1b1512');
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.filter = 'blur(1.6px)';
  ctx.fillStyle = '#120e0c';
  const base = y + h * (0.62 + rand() * 0.1);
  ctx.beginPath();
  ctx.moveTo(x, base);
  let px = x;
  while (px < x + w) {
    const roof = rand() < 0.4;
    const step = w * (0.12 + rand() * 0.2);
    ctx.lineTo(px + step * 0.5, base - (roof ? h * (0.18 + rand() * 0.14) : h * rand() * 0.05));
    px += step;
    ctx.lineTo(px, base - h * rand() * 0.04);
  }
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.fill();
  // One lit window.
  ctx.fillStyle = warm ? '#e8a659' : '#d8d0b8';
  ctx.fillRect(x + w * (0.2 + rand() * 0.5), base - h * 0.07, w * 0.035, h * 0.045);
  // Branches: a few recursive strokes.
  ctx.strokeStyle = '#120e0c';
  const branch = (bx, by, ang, len, depth) => {
    if (depth === 0) return;
    const ex = bx + Math.cos(ang) * len;
    const ey = by - Math.sin(ang) * len;
    ctx.lineWidth = depth * 0.9;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    branch(ex, ey, ang + 0.35 + rand() * 0.3, len * 0.72, depth - 1);
    branch(ex, ey, ang - 0.35 - rand() * 0.3, len * 0.7, depth - 1);
  };
  branch(x + w * (rand() < 0.5 ? 0.12 : 0.85), y + h, Math.PI / 2 + (rand() - 0.5) * 0.3, h * 0.28, 6);
  ctx.restore();
}

function drawImage(ctx, img, x, y, w, h) {
  const s = Math.max(w / img.width, h / img.height);
  const iw = img.width * s;
  const ih = img.height * s;
  ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) * 0.3, iw, ih);
}

const shortDate = (iso, year) => {
  const [, m] = String(iso ?? '').split('-').map(Number);
  return m ? `${MONTHS[m - 1].slice(0, 3)} '${String(year).slice(2)}` : `'${String(year).slice(2)}`;
};

// `img` is a loaded HTMLImageElement or null.
export function photo({ img, date, year, rand }) {
  const instant = year >= 1972;
  const w = instant ? 300 : 300;
  const h = instant ? 360 : 340;
  const { c, ctx } = canvas(w, h);
  ctx.fillStyle = instant ? '#ece6d8' : '#e2d6bb';
  ctx.fillRect(0, 0, w, h);
  const pad = instant ? 20 : 18;
  const iw = w - pad * 2;
  const ih = instant ? iw : h - pad * 2;
  ctx.save();
  ctx.filter = instant ? 'saturate(0.55) contrast(0.92) sepia(0.25)' : 'grayscale(1) sepia(0.55) contrast(1.05)';
  if (img) drawImage(ctx, img, pad, pad, iw, ih);
  else abstractScene(ctx, pad, pad, iw, ih, rand, instant);
  ctx.restore();
  // Fade toward the paper at the corners of the image: an old print's falloff.
  const fall = ctx.createRadialGradient(w / 2, pad + ih / 2, ih * 0.3, w / 2, pad + ih / 2, ih * 0.78);
  fall.addColorStop(0, 'rgba(0,0,0,0)');
  fall.addColorStop(1, instant ? 'rgba(30,20,30,0.35)' : 'rgba(60,40,20,0.3)');
  ctx.fillStyle = fall;
  ctx.fillRect(pad, pad, iw, ih);
  if (instant) {
    ctx.fillStyle = '#2b2356';
    ctx.font = '22px "Rock Salt", cursive';
    ctx.fillText(shortDate(date, year), pad + 6, h - 22);
  }
  foxing(ctx, w, h, rand, 'rgba(120,80,40,0.06)', instant ? 4 : 10);
  grain(ctx, w, h, rand, instant ? 0.07 : 0.12);
  return { canvas: c, aspect: w / h, tear: instant ? 0.1 : 0.55 };
}
