import { paint, between, speckle, stains } from './canvas.js';

function agedPaper(ctx, w, h, base) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  stains(ctx, w, h, 7, '120,88,40', 0.22);
  speckle(ctx, w, h, 2500, ['rgba(60,40,20,0.15)', 'rgba(255,250,235,0.08)'], 2);
  // Darkened, handled edges.
  const edge = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
  edge.addColorStop(0, 'rgba(70,45,20,0)');
  edge.addColorStop(1, 'rgba(70,45,20,0.55)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, w, h);
}

// "DON'T DO IT." in dark red ink that bled and ran.
export function noteTexture() {
  return paint(1024, 768, (ctx, w, h) => {
    agedPaper(ctx, w, h, '#cdbf9f');
    ctx.font = '120px "Rock Salt", "Bradley Hand", cursive';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = [["DON'T", h * 0.36], ['DO IT.', h * 0.66]];

    // Ink bleed: soft halo, then several jittered passes.
    ctx.shadowColor = 'rgba(90,0,0,0.6)';
    ctx.shadowBlur = 14;
    for (let pass = 0; pass < 4; pass++) {
      ctx.fillStyle = pass === 3 ? '#4a0303' : `rgba(110,8,8,${0.55 + pass * 0.1})`;
      for (const [text, y] of lines) {
        ctx.fillText(text, w / 2 + between(-3, 3), y + between(-3, 3));
      }
    }
    ctx.shadowBlur = 0;

    // Drips running down from the letters.
    for (let i = 0; i < 22; i++) {
      const [, y] = lines[i % 2];
      const x = between(w * 0.18, w * 0.82);
      const len = between(20, i % 5 === 0 ? 180 : 70);
      const width = between(3, 8);
      ctx.fillStyle = 'rgba(80,4,4,0.85)';
      ctx.fillRect(x - width / 2, y + 30, width, len);
      ctx.beginPath();
      ctx.arc(x, y + 30 + len, width * 0.85, 0, Math.PI * 2);
      ctx.fill();
    }
    speckle(ctx, w, h, 120, ['rgba(90,6,6,0.6)'], 6);
  });
}
