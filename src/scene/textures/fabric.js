import { paint, rand, between, speckle } from './canvas.js';
import { star } from './room.js';

// Curtain print: dusky violet cotton with gold stars and crescent moons.
export function curtainTexture() {
  return paint(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#3a2a6a';
    ctx.fillRect(0, 0, w, h);
    // Woven texture.
    for (let y = 0; y < h; y += 3) {
      ctx.fillStyle = `rgba(20,10,40,${between(0.05, 0.15)})`;
      ctx.fillRect(0, y, w, 1);
    }
    for (let i = 0; i < 26; i++) {
      const x = rand() * w;
      const y = rand() * h;
      ctx.fillStyle = rand() < 0.5 ? 'rgba(232,170,80,0.8)' : 'rgba(200,120,170,0.6)';
      if (i % 3 === 0) {
        ctx.beginPath();
        ctx.arc(x, y, 14, 0, Math.PI * 2);
        ctx.arc(x + 6, y - 4, 12, 0, Math.PI * 2, true);
        ctx.fill('evenodd');
      } else {
        star(ctx, x, y, between(6, 11));
      }
    }
    speckle(ctx, w, h, 2000, ['rgba(255,220,180,0.05)', 'rgba(0,0,0,0.15)'], 2);
  }, { repeat: true });
}

// Lamp shade: rose-violet fabric with scalloped panels. Its alpha is the
// light through the cloth, so the bulb glows warm through it.
export function shadeTexture() {
  return paint(256, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#5a2348');
    g.addColorStop(1, '#a8487a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,190,120,0.5)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= w; x += w / 8) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,200,140,0.35)';
    for (let i = 0; i < 40; i++) star(ctx, rand() * w, rand() * h, between(2, 5));
  });
}
