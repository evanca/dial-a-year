// The tunnel's layer in the game: one black layer over
// the room, under the utility cluster (tunnel.css), holding the plate (the
// last room frame, shown until the first tunnel frame and under the DOM
// fallback), the WebGL canvas, Skip Travel, the whisper's line and the
// polite live region. The canvas and the plate are aria-hidden.
import { el } from '../ui/dom.js';

export function mountTunnelDom({ parent = document.body, plate = null }) {
  const canvas = el('canvas', { className: 'tn-canvas', 'aria-hidden': 'true' });
  const skip = el('button', { type: 'button', className: 'tn-skip', hidden: true });
  const caption = el('p', { className: 'tn-caption', hidden: true }, el('span', { className: 'tn-caption__line' }));
  const live = el('p', { className: 'tn-live visually-hidden', 'aria-live': 'polite' });
  const root = el('div', { className: 'tn-root tn-layer' });
  if (plate) {
    plate.className = 'tn-plate';
    plate.setAttribute('aria-hidden', 'true');
    root.append(plate);
  }
  root.append(canvas, skip, caption, live);
  parent.append(root);
  return {
    root,
    canvas,
    plate,
    skip,
    live,
    // Black at once: the plate goes, the layer's own black shows.
    hidePlate() {
      if (plate) plate.hidden = true;
    },
    remove: () => root.remove(),
  };
}
