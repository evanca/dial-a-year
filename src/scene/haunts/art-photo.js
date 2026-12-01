import { paint, speckle } from '../textures/canvas.js';

// Original art for the TV and polaroid haunts, painted in code.

// The TV haunt's cheap stand-in (bind-tv.js), until the creature's picture
// is in or if it fails: a soft-edged grey mask, 128 × 128, white where the
// static darkens. Head and shoulders just behind the glass, centred.
export function tvMask() {
  return paint(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    const blob = (x, y, rx, ry, alpha) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(rx, ry);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, `rgba(255,255,255,${alpha})`);
      g.addColorStop(0.6, `rgba(255,255,255,${alpha * 0.8})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    blob(64, 50, 19, 23, 0.95); // head
    blob(64, 74, 9, 10, 0.8); // neck
    blob(64, 112, 52, 34, 0.9); // shoulders, cut by the bottom of the screen
  }, { data: true });
}

// The doorway polaroid: this room photographed from behind the player — the
// violet window, the lamp's amber pool on the desk, the cream phone, and a
// dark figure standing where the player stands, seen from the back.
// Same frame and size as polaroidTexture() in textures/props.js.
export function doorwayPolaroid() {
  return paint(200, 240, (ctx, w, h) => {
    ctx.fillStyle = '#efe8dc';
    ctx.fillRect(0, 0, w, h);
    const left = 14;
    const top = 14;
    const pw = w - 28;
    const ph = 172;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, pw, ph);
    ctx.clip();
    // The room in the dark, a little warmer at the desk.
    const room = ctx.createLinearGradient(0, top, 0, top + ph);
    room.addColorStop(0, '#1a1226');
    room.addColorStop(1, '#2a160e');
    ctx.fillStyle = room;
    ctx.fillRect(left, top, pw, ph);
    // The window, far left, with its glazing bars.
    ctx.fillStyle = '#343a83';
    ctx.fillRect(28, 40, 46, 58);
    ctx.fillStyle = '#1a1226';
    ctx.fillRect(49, 40, 3, 58);
    ctx.fillRect(28, 67, 46, 3);
    // The lamp's pool of light over the desk.
    const pool = ctx.createRadialGradient(112, 112, 4, 112, 112, 60);
    pool.addColorStop(0, 'rgba(255,176,102,0.75)');
    pool.addColorStop(1, 'rgba(255,176,102,0)');
    ctx.fillStyle = pool;
    ctx.fillRect(left, top, pw, ph);
    ctx.fillStyle = '#f2d9b5';
    ctx.beginPath();
    ctx.arc(112, 62, 5, 0, Math.PI * 2);
    ctx.fill();
    // The desk top and the phone on it.
    ctx.fillStyle = '#5a2a10';
    ctx.fillRect(left, 128, pw, 12);
    ctx.fillStyle = '#e8c89a';
    ctx.fillRect(100, 118, 26, 10);
    // The figure: head and shoulders from behind, nearly black, soft edged,
    // standing in front of the desk where the camera is.
    ctx.fillStyle = 'rgba(8,6,12,0.92)';
    ctx.beginPath();
    ctx.ellipse(100, 120, 13, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(62, top + ph);
    ctx.quadraticCurveTo(66, 142, 100, 138);
    ctx.quadraticCurveTo(134, 142, 138, top + ph);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // Instant-film fading toward the edges, and age.
    const fade = ctx.createRadialGradient(100, 100, 30, 100, 100, 120);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    fade.addColorStop(1, 'rgba(40,20,50,0.35)');
    ctx.fillStyle = fade;
    ctx.fillRect(left, top, pw, ph);
    speckle(ctx, w, h, 400, ['rgba(80,60,40,0.15)'], 2);
  });
}
