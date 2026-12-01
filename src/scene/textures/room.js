import { paint, rand, between, speckle, stains } from './canvas.js';

// Worn honey-brown desk wood (tex/desk_wood): long grain, wax sheen, a paler
// patch where hands rest, scuffs and dents. Wide enough not to repeat
// across the visible desk.
export function deskWoodTexture() {
  return paint(1024, 512, (ctx, w, h) => {
    const base = ctx.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, '#93552a');
    base.addColorStop(0.5, '#a5642f');
    base.addColorStop(1, '#8a4c24');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    grain(ctx, w, h, 260, '58,28,10', '200,140,80');
    // Knots.
    for (let i = 0; i < 3; i++) {
      const x = rand() * w;
      const y = rand() * h;
      for (let r = 26; r > 2; r -= 4) {
        ctx.strokeStyle = `rgba(60,26,8,${0.12 + (26 - r) / 80})`;
        ctx.beginPath();
        ctx.ellipse(x, y, r * 2.4, r * 0.7, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    stains(ctx, w, h, 5, '40,18,6', 0.35);
    // Hand-worn lighter patch near the front edge.
    const worn = ctx.createRadialGradient(w * 0.5, h * 0.85, 0, w * 0.5, h * 0.85, w * 0.35);
    worn.addColorStop(0, 'rgba(220,160,95,0.22)');
    worn.addColorStop(1, 'rgba(220,160,95,0)');
    ctx.fillStyle = worn;
    ctx.fillRect(0, 0, w, h);
    scratches(ctx, w, h, 90);
    speckle(ctx, w, h, 4000, ['rgba(30,12,4,0.25)', 'rgba(240,190,130,0.08)'], 2);
  }, { repeat: true });
}

// Worn floor planks (tex/floor_wood): darker wood in plank rows.
export function floorTexture() {
  return paint(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#4a2a16';
    ctx.fillRect(0, 0, w, h);
    grain(ctx, w, h, 120, '20,8,2', '120,70,36');
    for (let y = 0; y < h; y += 64) {
      ctx.fillStyle = 'rgba(10,4,0,0.7)';
      ctx.fillRect(0, y, w, 2);
      const joint = rand() * w;
      ctx.fillRect(joint, y, 2, 64);
    }
    scratches(ctx, w, h, 40);
  }, { repeat: true });
}

// Dark teal-blue painted wall (tex/wall_aged): faded star-and-moon stencil,
// low contrast, damp stains. Its own values drive a bump map, too.
export function wallTexture() {
  return paint(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#2a5262';
    ctx.fillRect(0, 0, w, h);
    stains(ctx, w, h, 8, '10,26,32', 0.5);
    ctx.fillStyle = 'rgba(120,160,170,0.10)';
    for (const [x, y] of [[96, 96], [352, 224], [160, 400], [448, 448], [256, 32]]) {
      for (const dx of [-w, 0, w]) {
        for (const dy of [-h, 0, h]) star(ctx, x + dx, y + dy, 16);
      }
    }
    ctx.fillStyle = 'rgba(120,160,170,0.08)';
    for (const [x, y] of [[300, 120], [60, 300]]) {
      ctx.beginPath();
      ctx.arc(x, y, 22, 0, Math.PI * 2);
      ctx.arc(x + 9, y - 6, 20, 0, Math.PI * 2, true);
      ctx.fill('evenodd');
    }
    // Brush strokes and grime.
    for (let i = 0; i < 300; i++) {
      ctx.fillStyle = `rgba(${rand() < 0.5 ? '0,10,14' : '70,110,120'},${between(0.03, 0.08)})`;
      ctx.fillRect(rand() * w, rand() * h, between(20, 80), between(1, 3));
    }
    speckle(ctx, w, h, 3000, ['rgba(0,0,0,0.25)', 'rgba(130,170,180,0.06)'], 2);
  }, { repeat: true });
}

// Cork (tex/cork_surface): coarse brown grain, stains and old pin holes.
// Kept a muted brown: under the amber lamp it reads warm, not orange.
export function corkTexture() {
  return paint(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#6e4428';
    ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, 40000, ['#5a3420', '#80543a', '#4a2a18', '#916246'], 3);
    stains(ctx, w, h, 3, '40,18,6', 0.2);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = 'rgba(20,6,0,0.8)';
      ctx.beginPath();
      ctx.arc(rand() * w, rand() * h, between(1, 2), 0, Math.PI * 2);
      ctx.fill();
    }
  }, { repeat: true });
}

export function dustSprite() {
  return paint(64, 64, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });
}

export function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

function grain(ctx, w, h, lines, dark, light) {
  for (let i = 0; i < lines; i++) {
    const y0 = rand() * h;
    const amp = between(1, 6);
    const freq = between(0.002, 0.01);
    ctx.strokeStyle = rand() < 0.6 ? `rgba(${dark},${between(0.15, 0.45)})` : `rgba(${light},${between(0.06, 0.2)})`;
    ctx.lineWidth = between(0.5, 3);
    ctx.beginPath();
    for (let x = 0; x <= w; x += 8) {
      const y = y0 + Math.sin(x * freq + i) * amp;
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function scratches(ctx, w, h, count) {
  for (let i = 0; i < count; i++) {
    ctx.strokeStyle = `rgba(230,190,140,${between(0.05, 0.15)})`;
    ctx.lineWidth = 0.6;
    const x = rand() * w;
    const y = rand() * h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + between(-60, 60), y + between(-8, 8));
    ctx.stroke();
  }
}
