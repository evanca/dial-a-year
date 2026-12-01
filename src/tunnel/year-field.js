// The year's glyph field for the vortex shader: the numerals in Cormorant
// Infant 600 (the dates face with lining figures by default: canvas text
// cannot ask for lnum), sharp at 70% plus
// a blurred copy at 45%, so a rising threshold first catches the strokes'
// cores and then their ragged, noisy edge. Red channel only matters.
import * as THREE from 'three';

export function yearField(year, { width = 1024, height = 384 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${Math.round(height * 0.86)}px "Cormorant Infant", "Cormorant Garamond", Georgia, serif`;
  const text = String(year);
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgb(179,179,179)';
  ctx.fillText(text, width / 2, height * 0.54);
  ctx.filter = `blur(${Math.round(height * 0.03)}px)`;
  ctx.fillStyle = 'rgb(115,115,115)';
  ctx.fillText(text, width / 2, height * 0.54);
  ctx.filter = 'none';
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return { texture, aspect: width / height };
}
