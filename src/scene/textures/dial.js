import { paint, rand, between } from './canvas.js';
import { DIGITS, HOLE_RING_RADIUS, HOLE_RADIUS, PLATE_RADIUS, holeAngle } from '../phone/dial-layout.js';

// Centre disc: brushed silver from the lathe, a few fine soft scratches, a
// light rub round the edge where fingers pass, and the exchange label
// printed in ink. Drawn for a cylinder cap, whose UVs run a quarter turn
// round from the dial's: the label is turned back so it reads upright.
export function silverDiscTexture() {
  return paint(1024, 1024, (ctx, w) => {
    const c = w / 2;
    ctx.fillStyle = '#c4beb3';
    ctx.fillRect(0, 0, w, w);
    for (let r = 6; r < c; r += 2) {
      ctx.strokeStyle = `rgba(${rand() < 0.5 ? '255,252,245' : '80,74,66'},${between(0.02, 0.07)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    edgeRub(ctx, c);
    fineScratches(ctx, c);
    exchangeLabel(ctx, c);
  });
}

// Fingers polish the rim a little brighter than the middle.
function edgeRub(ctx, c) {
  const g = ctx.createRadialGradient(c, c, c * 0.72, c, c, c);
  g.addColorStop(0, 'rgba(255,252,246,0)');
  g.addColorStop(0.75, 'rgba(255,252,246,0.16)');
  g.addColorStop(1, 'rgba(255,252,246,0.05)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c * 2, c * 2);
}

// Hairline scratches: short, faint, mostly following the turning wheel.
function fineScratches(ctx, c) {
  ctx.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const r = between(c * 0.2, c * 0.95);
    const a = rand() * Math.PI * 2;
    const span = between(0.04, 0.22);
    ctx.strokeStyle = rand() < 0.6 ? `rgba(255,252,245,${between(0.08, 0.2)})` : `rgba(60,54,46,${between(0.05, 0.12)})`;
    ctx.lineWidth = between(0.6, 1.2);
    ctx.beginPath();
    ctx.arc(c, c, r, a, a + span);
    ctx.stroke();
  }
}

// EXCHANGE / PAST 4-1940 / NO WAY BACK, each line shrunk until it clears
// the disc edge by at least 6% of the diameter.
function exchangeLabel(ctx, c) {
  const clear = c * 2 * 0.06;
  ctx.save();
  ctx.translate(c, c);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = 'rgba(28,24,20,0.7)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, c - clear * 0.6, 0, Math.PI * 2);
  ctx.stroke();
  const lines = [
    { text: 'EXCHANGE', y: -150, size: 74, color: '#1c1814' },
    { text: 'PAST 4-1940', y: 0, size: 128, color: '#1c1814' },
    { text: 'NO WAY BACK', y: 150, size: 70, color: '#6a0f0f' },
  ];
  for (const { text, y, size, color } of lines) {
    const fit = fitSize(ctx, text, size, y, c - clear * 1.6);
    ctx.font = `${fit}px "Special Elite", "Courier New", monospace`;
    ctx.fillStyle = color;
    ctx.fillText(text, 0, y);
  }
  ctx.restore();
}

function fitSize(ctx, text, size, y, radius) {
  for (let s = size; s > 12; s -= 2) {
    ctx.font = `${s}px "Special Elite", "Courier New", monospace`;
    const half = ctx.measureText(text).width / 2;
    const far = Math.abs(y) + s / 2;
    if (half * half + far * far <= radius * radius) return s;
  }
  return 12;
}

// Brushed nickel for the finger wheel: fine concentric rings from the lathe,
// lighter and darker, so the metal shows its grain under any light. The
// wheel's UVs are its own x, y (radius PLATE_RADIUS), mapped onto 0..1 here.
export function brushedWheelTexture() {
  const texture = paint(1024, 1024, (ctx, w) => {
    const c = w / 2;
    ctx.fillStyle = '#b9b9b6';
    ctx.fillRect(0, 0, w, w);
    for (let r = 4; r < c * 1.42; r += 1.5) {
      ctx.strokeStyle = `rgba(${rand() < 0.5 ? '250,250,248' : '60,60,62'},${between(0.04, 0.16)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
  texture.repeat.set(1 / (PLATE_RADIUS * 2), 1 / (PLATE_RADIUS * 2));
  texture.offset.set(0.5, 0.5);
  return texture;
}

// Number card under the finger wheel: off-white, with a dark numeral in a
// thin printed ring under each hole, so the digits read through the metal
// wheel.
export function dialPlateTexture() {
  return paint(1024, 1024, (ctx, w) => {
    const c = w / 2;
    // A touch cool, so under the amber lamp it reads off-white, not peach.
    ctx.fillStyle = '#e2e5e6';
    ctx.fillRect(0, 0, w, w);
    const toPx = c / PLATE_RADIUS;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    DIGITS.forEach((digit, i) => {
      const a = holeAngle(i);
      const x = c + Math.cos(a) * HOLE_RING_RADIUS * toPx;
      const y = c - Math.sin(a) * HOLE_RING_RADIUS * toPx;
      ctx.strokeStyle = 'rgba(30,26,22,0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, HOLE_RADIUS * toPx * 0.8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#16130f';
      ctx.font = 'bold 84px "Helvetica Neue", Arial, sans-serif';
      ctx.fillText(digit, x, y + 4);
    });
  });
}
