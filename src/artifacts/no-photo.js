// The designed look of a photo box with no picture
// : never a black box. The box keeps its frame and
// size and shows a light print in the object's own tint with the person's
// monogram, drawn by CSS from `data-initials` (pins.css,
// artifact-objects.css), so it adds no words to the face. Without a name
// (the prints peeking out under a pile) it is the plain light print.
import { initials } from './format.js';

export const NO_PHOTO = 'no-photo';

const mark = (name) => {
  const letters = initials(name);
  return letters ? ['span', { className: 'no-photo__mark', 'data-initials': letters }] : null;
};

export function noPhoto(className, name = null) {
  return ['div', { className: `${className} ${NO_PHOTO}`, 'aria-hidden': 'true' }, mark(name)];
}

// A mirrored image that fails to load turns its box into the same no-photo
// print. The box's `data-initials` (set when there is a name) keeps the
// monogram. A Spotify cover that fails keeps its box as its link to
// Spotify, still reachable. A box drawn as art (a video case's cover,
// `data-lost="art"`) only drops the image, so its drawn cover shows.
export function keepLostImagesDesigned(root) {
  for (const img of root.querySelectorAll('img')) {
    img.addEventListener('error', () => {
      const box = img.parentElement;
      if (!box) return;
      if (box.dataset?.lost === 'art') return img.remove();
      box.classList.add(NO_PHOTO);
      if (box.tagName !== 'A') box.setAttribute('aria-hidden', 'true');
      const letters = box.dataset?.initials;
      if (letters) {
        const span = box.ownerDocument.createElement('span');
        span.className = 'no-photo__mark';
        span.setAttribute('data-initials', letters);
        box.replaceChildren(span);
      } else box.replaceChildren();
    }, { once: true });
  }
}
