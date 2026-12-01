// Starts the pin pictures' preload (artifacts/preload-pins.js) for the chosen
// year, once per year, and cancels it when another year is chosen or the call
// ends before the tunnel (like the data run it rides on, year-preload.js).
import { preloadPinPictures } from '../artifacts/preload-pins.js';

export function createPinPictures({ data, media, preload = preloadPinPictures }) {
  let current = null; // { year, cancel }
  const cancel = () => {
    current?.cancel();
    current = null;
  };
  return {
    start(year) {
      if (current?.year === year) return;
      cancel();
      current = { year, ...preload({ year, data, media }) };
    },
    cancel(year) {
      if (current && (year === undefined || current.year === year)) cancel();
    },
  };
}
