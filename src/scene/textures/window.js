import { paint, rand, between } from './canvas.js';

// The view behind the window: the owner's haunted-mansion picture
// (app/main/room/mansion.webp, 768×1152). It loads after the
// room is built; until then, and if it fails, the sky is a plain night
// gradient in the picture's own edge colours. The canvas goes through
// paint(), so the quality tier scales it like every other texture (a weak
// phone uploads a quarter of the texels).
export const MANSION_URL = new URL('../../../app/main/room/mansion.webp', import.meta.url).href;

// The canvas covers the whole sky plane; the picture fills `PICTURE_RECT`
// on it (canvas units), where the room camera looks through the glass
// (room/window.js sizes the plane to match). Outside it the gradient
// shows, seen only at the edge of the glass in close shots.
export const SKY_SIZE = Object.freeze({ width: 900, height: 1260 });
export const PICTURE_RECT = Object.freeze({ x: 83, y: 80, width: 734, height: 1101 });
const NIGHT = ['#10234d', '#16295a', '#0c1934'];
const FEATHER = 36;

// No deadline: a slow boot (software GL compiling for many seconds) must
// not beat the load, and a late picture still replaces the gradient.
function loadPicture(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export function skyTexture({ load = loadPicture, url = MANSION_URL } = {}) {
  const texture = paint(SKY_SIZE.width, SKY_SIZE.height, night);
  const ready = Promise.resolve()
    .then(() => load(url))
    .catch(() => null)
    .then((img) => {
      if (!img) return false;
      // paint()'s context keeps its tier scale, so this draws in canvas units.
      drawPicture(texture.image.getContext('2d'), img);
      texture.needsUpdate = true;
      return true;
    });
  return { texture, ready };
}

function night(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, NIGHT[0]);
  g.addColorStop(0.55, NIGHT[1]);
  g.addColorStop(1, NIGHT[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

// The picture, its edges feathered into the gradient so no hard seam shows.
export function drawPicture(ctx, img) {
  const { x, y, width, height } = PICTURE_RECT;
  ctx.drawImage(img, x, y, width, height);
  const edges = [
    [x, y, x + FEATHER, y, x, y, FEATHER, height, 1],
    [x + width, y, x + width - FEATHER, y, x + width - FEATHER, y, FEATHER, height, 1],
    [x, y, x, y + FEATHER, x, y, width, FEATHER, 0],
    [x, y + height, x, y + height - FEATHER, x, y + height - FEATHER, width, FEATHER, 2],
  ];
  for (const [x0, y0, x1, y1, rx, ry, rw, rh, c] of edges) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, NIGHT[c]);
    g.addColorStop(1, `${NIGHT[c]}00`);
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  }
}

// Rain on the glass (tex/window_rain, mask half): streaks with a drop at
// the end, beads, and misted condensation along the bottom. Mostly clear.
export function rainTexture() {
  return paint(512, 768, (ctx, w, h) => {
    const mist = ctx.createLinearGradient(0, h * 0.6, 0, h);
    mist.addColorStop(0, 'rgba(180,170,230,0)');
    mist.addColorStop(1, 'rgba(180,170,230,0.28)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 220; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const len = between(20, 160);
      ctx.strokeStyle = `rgba(210,200,255,${between(0.1, 0.35)})`;
      ctx.lineWidth = between(0.6, 2);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + between(-4, 4), y + len / 3, x + between(-6, 6), y + len / 1.5, x + between(-3, 3), y + len);
      ctx.stroke();
      ctx.fillStyle = 'rgba(225,215,255,0.45)';
      ctx.beginPath();
      ctx.arc(x, y + len, between(1, 3), 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = `rgba(230,220,255,${between(0.15, 0.4)})`;
      ctx.beginPath();
      ctx.arc(rand() * w, rand() * h, between(0.6, 2), 0, Math.PI * 2);
      ctx.fill();
    }
  });
}
