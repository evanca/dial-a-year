// One image for a fragment or the plate: resolves with the decoded image,
// or null if it fails or misses its deadline. Never rejects.
export function loadImage(src, { deadline = 1500, timers = globalThis, Img = globalThis.Image } = {}) {
  return Promise.race([
    new Promise((resolve) => {
      const img = new Img();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    }),
    new Promise((resolve) => timers.setTimeout(() => resolve(null), deadline)),
  ]);
}
