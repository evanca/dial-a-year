import { paint } from '../textures/canvas.js';

// The handprint haunt's art: cut from the owner's reference
// picture, app/main/room/handprint-haunt.webp (672 × 660,
// owner-supplied art). One atlas, three panels:
//   left (448 × 660)       the view through the window, the glazing bars
//                          painted out: the hooded figure and the hand
//   top right (224 × 330)  the figure's mask, grey
//   low right (224 × 330)  the hand's mask, grey
// The view panel spans the window's glass edge to edge, in the reference's
// own framing, so the hand and the figure land where the picture has them.
// Masks are grey, not alpha: a canvas keeps colour premultiplied, so colour
// under alpha 0 would be lost.
export const HANDPRINT_ART_URL = new URL('../../../app/main/room/handprint-haunt.webp', import.meta.url).href;
export const ATLAS = Object.freeze({ width: 672, height: 660, view: 448 });

// The fingertips in window UV (0 … 1 across the glass, y up), pinky to
// thumb, a little back from each tip, where the glow and the drips start.
export const HANDPRINT_TIPS = Object.freeze([
  [0.094, 0.47], [0.236, 0.563], [0.381, 0.618], [0.507, 0.556], [0.578, 0.364],
]);

// The atlas as a texture. The canvas is blank until the picture loads (and
// stays blank if it fails); `ready` resolves true once it is drawn. The
// canvas goes through paint(), so the quality tier scales it: a weak phone
// uploads a quarter of the texels.
export function handprintArt() {
  const texture = paint(ATLAS.width, ATLAS.height, () => {}, { data: true });
  const ready = new Promise((resolve) => {
    if (typeof Image === 'undefined') return resolve(false);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      texture.image.getContext('2d').drawImage(img, 0, 0, ATLAS.width, ATLAS.height);
      texture.needsUpdate = true;
      resolve(true);
    };
    img.onerror = () => resolve(false);
    img.src = HANDPRINT_ART_URL;
  });
  return { texture, ready };
}
