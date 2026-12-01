import * as THREE from 'three';
import { ITEM_IDS } from '../../../reactions/items/catalog.js';

// Review and test hooks for the room items. `window.__roomItems`
// is always there, like `__lightning`, for the browser tests:
//   ids               the item ids, in the keyboard list's order
//   point(id)         where to click an item on screen: the client point of
//                     the middle of its first hit box, or null off screen
//   last              the last activation's result (control.js)
//   activate(id)      as a click on it
// `?roomReact=<id>` (it also skips the dare) opens the room with that
// reaction held `&roomReactAt=<ms>` in (1000 by default), silently, for
// screenshots; window.__previewRoomReaction(id, ms) does the same later and
// __resetRoomReactions() puts the room back.
export function setupItemReview({ params, ids = ITEM_IDS, camera, canvas, boxes, control, preview, reset }) {
  const centre = new THREE.Vector3();
  const hooks = {
    ids,
    last: null,
    point(id) {
      const item = boxes().find((entry) => entry.id === id);
      if (!item) return null;
      const { min, max } = item.boxes[0];
      centre.set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2).project(camera);
      if (Math.abs(centre.x) > 1 || Math.abs(centre.y) > 1 || centre.z > 1) return null;
      const rect = canvas.getBoundingClientRect();
      return { x: rect.left + ((centre.x + 1) / 2) * rect.width, y: rect.top + ((1 - centre.y) / 2) * rect.height };
    },
    activate: (id) => control.activate(id),
  };
  window.__roomItems = hooks;
  window.__previewRoomReaction = (id, ms = 1000) => preview(id, ms);
  window.__resetRoomReactions = reset;

  const id = params.get('roomReact');
  if (id && ids.includes(id)) {
    const at = Number(params.get('roomReactAt'));
    preview(id, Number.isFinite(at) && at >= 0 && params.has('roomReactAt') ? at : 1000);
  }
  return hooks;
}
