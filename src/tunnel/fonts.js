// Canvas text does not trigger a webfont load, so the tunnel asks for each
// face its painters and year field use (public/assets/fonts/fonts.css). Resolves by
// the deadline whatever happens; a late face falls back to its stack.
export const FACES = Object.freeze([
  '600 64px "Cormorant Garamond"', '600 64px "Cormorant Infant"', '16px "Courier Prime"', '600 16px "Courier Prime"',
  '24px "Rock Salt"', '17px "Atkinson Hyperlegible"',
]);

export function loadFonts({ deadline = 3000, fonts = globalThis.document?.fonts, timers = globalThis } = {}) {
  const all = Promise.all(FACES.map((f) => fonts?.load(f).catch(() => null)));
  return Promise.race([all, new Promise((r) => timers.setTimeout(r, deadline))]);
}
