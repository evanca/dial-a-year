// A twisted sweet wrapper from the desk's candy bowl: waxed paper wound
// round a sweet, crinkled, with two crimped ends whose folds catch the light
// unevenly. Original artwork. Colours stay off magenta (the lava lamp's).
import { canvas, grain } from './art-kit.js';

const COLOURWAYS = [
  ['#ec5109', '#efe3c6'], // pumpkin on cream
  ['#7a1410', '#f1c66f'], // crimson on butterscotch
  ['#2b2356', '#e9dcc0'], // violet on wax white
];

// The body: a rounded pillow with cylindrical shading and wavy stripes.
function body(ctx, x, y, w, h, [ink, base], rand) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x + 10, y + 4);
  ctx.bezierCurveTo(x + w * 0.3, y - 3, x + w * 0.7, y + 3, x + w - 10, y + 2);
  ctx.quadraticCurveTo(x + w + 6, y + h / 2, x + w - 8, y + h - 3);
  ctx.bezierCurveTo(x + w * 0.7, y + h + 4, x + w * 0.3, y + h - 2, x + 8, y + h - 4);
  ctx.quadraticCurveTo(x - 6, y + h / 2, x + 10, y + 4);
  ctx.clip();
  ctx.fillStyle = base;
  ctx.fillRect(x - 10, y - 10, w + 20, h + 20);
  ctx.fillStyle = ink;
  for (let sx = x - 20; sx < x + w + 20; sx += 22 + rand() * 6) {
    const wob = (rand() - 0.5) * 10;
    ctx.beginPath();
    ctx.moveTo(sx, y - 6);
    ctx.bezierCurveTo(sx + 10 + wob, y + h * 0.3, sx - 4 - wob, y + h * 0.7, sx + 6, y + h + 6);
    ctx.lineTo(sx + 16, y + h + 6);
    ctx.bezierCurveTo(sx + 6 - wob, y + h * 0.7, sx + 22 + wob, y + h * 0.3, sx + 11, y - 6);
    ctx.fill();
  }
  const shade = ctx.createLinearGradient(0, y, 0, y + h);
  shade.addColorStop(0, 'rgba(20,8,4,0.45)');
  shade.addColorStop(0.22, 'rgba(255,248,230,0.32)');
  shade.addColorStop(0.32, 'rgba(255,248,230,0.05)');
  shade.addColorStop(0.75, 'rgba(20,8,4,0.12)');
  shade.addColorStop(1, 'rgba(20,8,4,0.55)');
  ctx.fillStyle = shade;
  ctx.fillRect(x - 10, y - 10, w + 20, h + 20);
  // Crinkles: short broken creases, light above a dark line.
  for (let i = 0; i < 26; i++) {
    const cx = x + rand() * w;
    const cy = y + rand() * h;
    const len = 6 + rand() * 18;
    const ang = (rand() - 0.5) * 1.2 + (rand() < 0.5 ? 0 : Math.PI / 2);
    for (const [dy, col] of [[0, 'rgba(255,250,236,0.35)'], [1.4, 'rgba(25,10,5,0.3)']]) {
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy);
      ctx.lineTo(cx + Math.cos(ang) * len * 0.5, cy + dy + Math.sin(ang) * len * 0.5 + (rand() - 0.5) * 3);
      ctx.lineTo(cx + Math.cos(ang) * len, cy + dy + Math.sin(ang) * len);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// A crimped end: uneven fold wedges fanning out of the twist, each lit
// on one side, the outer edge ragged where the wax paper was cut.
function end(ctx, x0, cy, dir, h, [ink, base], rand) {
  const folds = 11;
  for (let i = 0; i < folds; i++) {
    const t = i / (folds - 1);
    const spread = (t - 0.5) * h * (0.8 + rand() * 0.25);
    const len = 40 + rand() * 26;
    const tipA = [x0 + dir * len, cy + spread - 5 - rand() * 4];
    const tipB = [x0 + dir * (len - 6 + rand() * 10), cy + spread + 5 + rand() * 4];
    ctx.fillStyle = i % 3 === 1 ? ink : base;
    ctx.beginPath();
    ctx.moveTo(x0, cy + (t - 0.5) * 12);
    ctx.lineTo(...tipA);
    ctx.lineTo(...tipB);
    ctx.closePath();
    ctx.fill();
    const lit = ctx.createLinearGradient(x0, cy, tipA[0], tipA[1]);
    lit.addColorStop(0, 'rgba(20,8,4,0.55)');
    lit.addColorStop(1, i % 2 ? 'rgba(255,248,230,0.3)' : 'rgba(20,8,4,0.18)');
    ctx.fillStyle = lit;
    ctx.fill();
  }
  // The twist itself: a tight dark knot.
  ctx.fillStyle = 'rgba(25,10,5,0.6)';
  ctx.beginPath();
  ctx.ellipse(x0, cy, 5, 11, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function wrapper({ rand }) {
  const w = 360;
  const h = 170;
  const { c, ctx } = canvas(w, h);
  const colours = COLOURWAYS[Math.floor(rand() * COLOURWAYS.length)];
  const bx = 92;
  const bw = w - 184;
  const by = 40;
  const bh = h - 80;
  end(ctx, bx + 4, h / 2, -1, h * 0.85, colours, rand);
  end(ctx, bx + bw - 4, h / 2, 1, h * 0.85, colours, rand);
  body(ctx, bx, by, bw, bh, colours, rand);
  grain(ctx, w, h, rand, 0.05);
  return { canvas: c, aspect: w / h, tear: 0.15, cutout: true };
}
