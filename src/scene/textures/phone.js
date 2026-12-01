import { paint, rand, between, speckle } from './canvas.js';

// Roughness for the cream plastic: satin (≈0.45) with glossier finger-worn
// patches and duller scuffs and dust.
export function plasticWearTexture() {
  return paint(256, 256, (ctx, w, h) => {
    ctx.fillStyle = 'rgb(115,115,115)';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = between(10, 40);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(70,70,70,0.6)');
      g.addColorStop(1, 'rgba(70,70,70,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    for (let i = 0; i < 90; i++) {
      ctx.strokeStyle = `rgba(200,200,200,${between(0.2, 0.6)})`;
      ctx.lineWidth = between(0.4, 1.2);
      const x = rand() * w;
      const y = rand() * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + between(-18, 18), y + between(-6, 6));
      ctx.stroke();
    }
    speckle(ctx, w, h, 1800, ['rgba(190,190,190,0.5)', 'rgba(60,60,60,0.4)'], 1.5);
  }, { repeat: true, data: true });
}
