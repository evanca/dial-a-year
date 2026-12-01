// Screenshots for the accessibility suites: a box as decoded pixels, or the
// viewport as a JPEG on disk (the zoom and reflow evidence).
import { writeFileSync } from 'node:fs';
import { decodePng } from '../../../tools/browser/png.mjs';

// The rendering has caught up: two animation frames.
export const frames = (page) => page.evaluate(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))`);

// A box in CSS px of the viewport, at one screen px per CSS px.
export async function boxPixels(page, { x, y, width, height }) {
  await frames(page);
  const clip = {
    x: Math.max(0, Math.floor(x)), y: Math.max(0, Math.floor(y)),
    width: Math.max(1, Math.ceil(width)), height: Math.max(1, Math.ceil(height)), scale: 1,
  };
  const { data } = await page.send('Page.captureScreenshot', { format: 'png', clip, fromSurface: true });
  return decodePng(Buffer.from(data, 'base64'));
}

export async function viewportPixels(page) {
  await frames(page);
  const { data } = await page.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  return decodePng(Buffer.from(data, 'base64'));
}

export async function saveJpeg(page, file) {
  await frames(page);
  const { data } = await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 82, fromSurface: true });
  writeFileSync(file, Buffer.from(data, 'base64'));
  return file;
}
