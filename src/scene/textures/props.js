import { paint, rand, between, speckle } from './canvas.js';

// CRT static: blue-white snow with scan lines (emissive). `random` lets the
// moving static (room/crt-static.js) paint more frames of the same noise
// without disturbing the room's seeded sequence.
export function staticTexture(random = rand) {
  const range = random === rand ? between : (min, max) => min + random() * (max - min);
  return paint(256, 192, (ctx, w, h) => {
    ctx.fillStyle = '#0c1424';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const v = Math.floor(range(60, 255));
      ctx.fillStyle = `rgba(${v * 0.75},${v * 0.85},${v},${range(0.3, 0.9)})`;
      ctx.fillRect(random() * w, random() * h, range(1, 2.5), 1);
    }
    for (let y = 0; y < h; y += 3) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(0, y, w, 1);
    }
    const vignette = ctx.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, w * 0.65);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.7)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
  });
}

// Spiral notebook page: ruled lines, a doodled haunted house, moon and stars.
export function notebookTexture() {
  return paint(256, 320, (ctx, w, h) => {
    ctx.fillStyle = '#ece2cb';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(80,110,170,0.35)';
    for (let y = 40; y < h; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(180,40,40,0.4)';
    ctx.beginPath();
    ctx.moveTo(30, 0);
    ctx.lineTo(30, h);
    ctx.stroke();
    ctx.strokeStyle = '#1c1830';
    ctx.lineWidth = 2;
    ctx.strokeRect(120, 170, 70, 60);
    ctx.beginPath();
    ctx.moveTo(112, 172);
    ctx.lineTo(155, 120);
    ctx.lineTo(198, 172);
    ctx.moveTo(170, 140);
    ctx.lineTo(170, 105);
    ctx.lineTo(185, 120);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(80, 90, 18, Math.PI * 0.3, Math.PI * 1.7);
    ctx.stroke();
    ctx.font = '22px "Special Elite", monospace';
    ctx.fillStyle = '#1c1830';
    ctx.fillText('* *', 200, 80);
    ctx.fillText('boo', 50, 280);
  });
}

// Polaroid: white frame, a dim violet photo of a house at night.
export function polaroidTexture() {
  return paint(200, 240, (ctx, w, h) => {
    ctx.fillStyle = '#efe8dc';
    ctx.fillRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 14, 0, 186);
    g.addColorStop(0, '#2a2458');
    g.addColorStop(1, '#5a3a6a');
    ctx.fillStyle = g;
    ctx.fillRect(14, 14, w - 28, 172);
    ctx.fillStyle = '#120d24';
    ctx.fillRect(60, 110, 80, 76);
    ctx.beginPath();
    ctx.moveTo(52, 112);
    ctx.lineTo(100, 70);
    ctx.lineTo(148, 112);
    ctx.fill();
    ctx.fillStyle = '#ffb066';
    ctx.fillRect(80, 130, 10, 12);
    ctx.fillRect(110, 130, 10, 12);
    speckle(ctx, w, h, 400, ['rgba(80,60,40,0.15)'], 2);
  });
}

// Comic/magazine cover: loud orange and purple with a grinning pumpkin.
export function magazineTexture() {
  return paint(256, 340, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#5b1e6e');
    g.addColorStop(1, '#2a1240');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ec5109';
    ctx.font = 'bold 44px Impact, "Arial Black", sans-serif';
    ctx.fillText('FRIGHT', 20, 56);
    ctx.fillStyle = '#ffd36a';
    ctx.font = 'bold 22px Impact, "Arial Black", sans-serif';
    ctx.fillText('NIGHT TALES', 24, 86);
    ctx.fillStyle = '#ec5109';
    ctx.beginPath();
    ctx.ellipse(w / 2, 220, 80, 66, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd36a';
    for (const x of [-30, 30]) {
      ctx.beginPath();
      ctx.moveTo(w / 2 + x - 14, 210);
      ctx.lineTo(w / 2 + x, 186);
      ctx.lineTo(w / 2 + x + 14, 210);
      ctx.fill();
    }
    ctx.fillRect(w / 2 - 40, 240, 80, 12);
    speckle(ctx, w, h, 800, ['rgba(255,255,255,0.08)', 'rgba(0,0,0,0.2)'], 2);
  });
}

// VHS sleeve spine label: off-white sticker with a hand-written title band.
export function vhsLabelTexture() {
  return paint(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#141216';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e9e0cc';
    ctx.fillRect(30, 12, w - 60, h - 24);
    ctx.fillStyle = '#7a1410';
    ctx.font = '22px "Special Elite", monospace';
    ctx.fillText('HALLOWEEN 93', 44, 40);
  });
}
