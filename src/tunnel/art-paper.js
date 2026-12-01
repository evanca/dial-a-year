// Paper fragments: a newsprint clipping, a cinema ticket stub, the room's
// DON'T DO IT. note (the candy wrapper is art-wrapper.js). Each returns { canvas, aspect, tear }:
// `tear` is how ragged the shader cuts its outline (0 clean, 1 torn).
import { canvas, dateline, foxing, grain, greek, wrap } from './art-kit.js';

// A torn piece of a newspaper column. The dateline and the line of body
// type are the archive's own record (an event's date and summary); the
// headline is greeked: the archive holds no period headline to quote.
export function clipping({ date, text, rand, aged }) {
  const w = 320;
  const h = 400;
  const { c, ctx } = canvas(w, h);
  ctx.fillStyle = aged ? '#d8c7a2' : '#e3dccb';
  ctx.fillRect(0, 0, w, h);
  foxing(ctx, w, h, rand, aged ? 'rgba(110,70,30,0.09)' : 'rgba(90,80,60,0.05)');
  ctx.fillStyle = '#2a211a';
  ctx.font = '600 15px "Courier Prime", monospace';
  ctx.fillText(dateline(date).toUpperCase(), 18, 30);
  ctx.fillRect(18, 38, w - 36, 2);
  greek(ctx, 18, 52, w - 36, 54, rand, { lineH: 18, ink: 'rgba(30,22,16,0.82)' });
  ctx.font = '17px "Cormorant Garamond", Georgia, serif';
  ctx.fillStyle = '#2a211a';
  const end = wrap(ctx, text, 18, 132, w - 36, 20, 5);
  greek(ctx, 18, end + 18, (w - 44) / 2, h - end - 30, rand, { lineH: 8 });
  greek(ctx, w / 2 + 4, end + 18, (w - 44) / 2, h - end - 30, rand, { lineH: 8 });
  grain(ctx, w, h, rand, 0.1);
  return { canvas: c, aspect: w / h, tear: 1 };
}

export function ticket({ title, year, rand }) {
  const w = 360;
  const h = 170;
  const { c, ctx } = canvas(w, h);
  ctx.fillStyle = year < 1970 ? '#c9a46a' : '#d9a0a6';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(60,20,20,0.6)';
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  ctx.moveTo(w - 70, 0);
  ctx.lineTo(w - 70, h);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#3b1414';
  ctx.font = '700 30px "Courier Prime", monospace';
  ctx.fillText('ADMIT ONE', 22, 52);
  ctx.font = '600 19px "Cormorant Garamond", Georgia, serif';
  wrap(ctx, title, 22, 88, w - 110, 22, 2);
  ctx.font = '15px "Courier Prime", monospace';
  ctx.fillText(String(year), 22, h - 22);
  ctx.save();
  ctx.translate(w - 34, h / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.fillText(`No ${String(100000 + Math.floor(rand() * 899999))}`, 0, 6);
  ctx.restore();
  grain(ctx, w, h, rand, 0.08);
  return { canvas: c, aspect: w / h, tear: 0.35 };
}

// The note from the corkboard (S01–S02), pulled into the tunnel with the room.
export function note({ rand }) {
  const w = 300;
  const h = 260;
  const { c, ctx } = canvas(w, h);
  ctx.fillStyle = '#f1c66f';
  ctx.fillRect(0, 0, w, h);
  foxing(ctx, w, h, rand, 'rgba(140,80,20,0.08)', 5);
  ctx.fillStyle = '#7a1410';
  ctx.font = '44px "Rock Salt", cursive';
  ctx.save();
  ctx.translate(40, 112);
  ctx.rotate(-0.05);
  ctx.fillText("DON'T", 0, 0);
  ctx.fillText('DO IT.', 14, 78);
  ctx.restore();
  grain(ctx, w, h, rand, 0.06);
  return { canvas: c, aspect: w / h, tear: 0.2 };
}
