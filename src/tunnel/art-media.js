// Media fragments: a record in its paper sleeve, a strip of film and a VHS
// label. Original artwork; only the title, artist and year are real data.
import { canvas, grain, wrap } from './art-kit.js';

// A 7" (or, before 1955, a 10" 78) in a plain paper company sleeve with a
// round cut-out, the disc's label showing through.
export function sleeve({ title, artist, year, rand }) {
  const w = 360;
  const h = 360;
  const { c, ctx } = canvas(w, h);
  const old = year < 1955;
  ctx.fillStyle = old ? '#b58f5c' : '#e9e1cf';
  ctx.fillRect(0, 0, w, h);
  // Disc edge peeking out of the open side.
  ctx.fillStyle = '#141010';
  ctx.beginPath();
  ctx.arc(w - 20, h / 2, h * 0.44, -0.5, 0.5);
  ctx.lineTo(w, h / 2);
  ctx.fill();
  // The cut-out: grooves, then the label.
  const r = 96;
  ctx.save();
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#151111';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(255,240,220,0.07)';
  for (let g = 62; g < r; g += 2.2) {
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, g, 0, Math.PI * 2);
    ctx.stroke();
  }
  const label = [['#7a1410', '#efe3c6'], ['#2b2356', '#f1c66f'], ['#ec5109', '#1b1210']][Math.floor(rand() * 3)];
  ctx.fillStyle = label[0];
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = label[1];
  ctx.textAlign = 'center';
  ctx.font = '600 13px "Courier Prime", monospace';
  wrap(ctx, title.toUpperCase(), w / 2, h / 2 - 26, 92, 14, 2);
  ctx.font = '12px "Courier Prime", monospace';
  ctx.fillText(artist, w / 2, h / 2 + 30);
  ctx.fillStyle = '#0a0808';
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, old ? 4 : 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Ring wear on the sleeve.
  ctx.strokeStyle = old ? 'rgba(60,35,15,0.25)' : 'rgba(80,60,40,0.16)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, h * 0.43, 0, Math.PI * 2);
  ctx.stroke();
  grain(ctx, w, h, rand, 0.09);
  return { canvas: c, aspect: 1, tear: 0.25 };
}

// Three frames of film with sprocket holes and an original edge code; the
// frames hold nothing but exposure: light leaks and grain, never a still.
export function film({ title, year, rand }) {
  const w = 200;
  const h = 460;
  const { c, ctx } = canvas(w, h);
  ctx.fillStyle = '#2a1a10';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#0c0807';
  for (let y = 8; y < h; y += 22) {
    ctx.fillRect(8, y, 16, 12);
    ctx.fillRect(w - 24, y, 16, 12);
  }
  const fh = (h - 40) / 3;
  for (let i = 0; i < 3; i++) {
    const y = 14 + i * (fh + 6);
    const g = ctx.createLinearGradient(0, y, 0, y + fh);
    const warm = 0.3 + rand() * 0.5;
    g.addColorStop(0, `rgba(${180 + warm * 60},${110 + warm * 50},70,0.9)`);
    g.addColorStop(0.5 + (rand() - 0.5) * 0.4, 'rgba(40,24,18,1)');
    g.addColorStop(1, `rgba(90,${60 + warm * 30},80,0.9)`);
    ctx.fillStyle = g;
    ctx.fillRect(34, y, w - 68, fh);
    // Scratches.
    ctx.strokeStyle = 'rgba(240,225,200,0.25)';
    for (let s = 0; s < 3; s++) {
      const sx = 34 + rand() * (w - 68);
      ctx.beginPath();
      ctx.moveTo(sx, y);
      ctx.lineTo(sx + (rand() - 0.5) * 6, y + fh);
      ctx.stroke();
    }
  }
  ctx.save();
  ctx.translate(w - 2, h / 2);
  ctx.rotate(Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8a659';
  ctx.font = '11px "Courier Prime", monospace';
  ctx.fillText(`SAFETY FILM · ${year} · ${title.toUpperCase().slice(0, 26)}`, 0, 0);
  ctx.restore();
  grain(ctx, w, h, rand, 0.1);
  return { canvas: c, aspect: w / h, tear: 0.05 };
}

// A VHS spine label from the desk's tape pile (the room's HALLOWEEN 93).
export function vhs({ rand }) {
  const w = 420;
  const h = 110;
  const { c, ctx } = canvas(w, h);
  ctx.fillStyle = '#141216';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#efe6d2';
  ctx.fillRect(26, 22, w - 52, h - 44);
  ctx.fillStyle = '#2b2356';
  ctx.font = '30px "Rock Salt", cursive';
  ctx.fillText('HALLOWEEN 93', 44, h / 2 + 12);
  ctx.strokeStyle = 'rgba(122,20,16,0.5)';
  ctx.beginPath();
  ctx.moveTo(30, 30);
  ctx.lineTo(w - 30, 30);
  ctx.stroke();
  grain(ctx, w, h, rand, 0.06);
  return { canvas: c, aspect: w / h, tear: 0.05 };
}
