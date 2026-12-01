import * as THREE from 'three';
import { WINDOW } from '../window.js';
import { WALL_Z, WALL_THICKNESS } from '../shell.js';
import { SHELVES } from '../shelves.js';
import { LAMP } from '../lamp.js';
import { BOWL } from '../props/desk-set.js';

// Each room item's hit boxes in room space, for the picking in
// src/reactions/items/pick.js: { id, boxes: [{ min, max }] }. Fitted by
// hand to where room.js puts each prop, a little generous so a tap on a
// phone finds it. The note and the ghost are measured from their meshes,
// so the note's box follows it onto the desk after it falls.

const WALL_FRONT = WALL_Z + WALL_THICKNESS / 2;
const box = (min, max) => ({ min, max });

const STATIC = {
  // The glass, the frame and both curtains, from the curtain hems up.
  window: [box([WINDOW.left - 1.5, WINDOW.bottom - 1.1, WALL_Z - 0.05], [WINDOW.right + 1.3, WINDOW.top + 0.8, WALL_Z + 0.95])],
  // The desk jack-o'-lantern on its stack of tapes (room.js).
  pumpkin: [box([-5.9, 0.75, -2.0], [-4.5, 1.85, -0.6])],
  // The top and bottom rows of books on the bookcase (shelves.js).
  books: [0.08, 4.28].map((y) => box([SHELVES.left, y, WALL_FRONT], [SHELVES.right, y + 1.2, WALL_FRONT + SHELVES.depth + 0.05])),
  // The shade, its fringe and the charms below it.
  lamp: [box([LAMP.x - 0.95, LAMP.y - 0.8, LAMP.z - 0.95], [LAMP.x + 0.95, LAMP.y + 0.7, LAMP.z + 0.95])],
  candy: [box([BOWL.x - BOWL.rim, 0, BOWL.z - BOWL.rim], [BOWL.x + BOWL.rim, BOWL.height + 0.15, BOWL.z + BOWL.rim])],
  // The lava lamp at (3.1, -2.75), 1.96 tall.
  lava: [box([2.75, 0, -3.1], [3.45, 1.96, -2.4])],
  // The TV at (5.4, -2.4), turned 0.3 rad: the turned cabinet's bounds.
  tv: [box([4.27, 0, -3.4], [6.53, 1.55, -1.4])],
};

export function createHitBoxes(room) {
  const ghost = fromObject(room.getObjectByName('shelf-ghost'), 0.06);
  const { note } = room.userData;
  const items = [
    ...Object.entries(STATIC).map(([id, boxes]) => ({ id, boxes })),
    { id: 'ghost', boxes: [ghost] },
    { id: 'note', boxes: null },
  ];
  const noteItem = items.at(-1);
  // The note's box, measured when asked: it may have fallen since.
  return () => {
    noteItem.boxes = [fromObject(note, 0.05)];
    return items;
  };
}

const scratch = new THREE.Box3();
function fromObject(object, margin) {
  object.updateWorldMatrix(true, true);
  scratch.setFromObject(object).expandByScalar(margin);
  return box(scratch.min.toArray(), scratch.max.toArray());
}
