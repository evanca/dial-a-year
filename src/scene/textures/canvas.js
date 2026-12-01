import * as THREE from 'three';

// Seeded random so every reload paints the same room.
let seed = 1985;
export function rand() {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}

export function between(min, max) {
  return min + rand() * (max - min);
}

// The quality tier scales every painted texture and caps its filtering, so
// a weak phone uploads a quarter of the texels. Draw code always works in
// the full logical size.
const limits = { scale: 1, anisotropy: 8 };
export function configureTextures({ scale, anisotropy }) {
  Object.assign(limits, { scale, anisotropy });
}

// Paints onto a fresh canvas and wraps it as a texture (sRGB colour unless
// `data` is set, for roughness and bump maps).
export function paint(width, height, draw, { repeat = false, data = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(16, Math.round(width * limits.scale));
  canvas.height = Math.max(16, Math.round(height * limits.scale));
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width / width, canvas.height / height);
  draw(ctx, width, height);

  const texture = new THREE.CanvasTexture(canvas);
  if (!data) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = limits.anisotropy;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

export function speckle(ctx, w, h, count, colors, maxSize = 2) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
    ctx.fillRect(rand() * w, rand() * h, between(0.5, maxSize), between(0.5, maxSize));
  }
}

// Soft brown blotches: water damage, old spills, age.
export function stains(ctx, w, h, count, rgb, maxAlpha) {
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = between(w * 0.05, w * 0.3);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${between(0.3, 1) * maxAlpha})`);
    g.addColorStop(0.7, `rgba(${rgb},${0.4 * maxAlpha})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
}
