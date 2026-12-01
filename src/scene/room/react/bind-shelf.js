import * as THREE from 'three';

// Scene bindings for the bookcase: one book slides out of the shelf
// and back, and the shelf ghost looks away and snaps its head back to the
// camera.
//
// The books are one instanced mesh (shelves.js): a slide moves one
// instance's matrix, no new draw call. The ghost is its own object, maybe
// already turned by a haunt; it turns from wherever it stands and
// back there.
// In reduced motion it only falls into shadow: its body gets its own copy of
// the shared white material (the same shader, so no new program).

// How far a book comes out, toward the room, and how far it tips forward.
const SLIDE = 0.3;
const TIP = 0.4;
// Books above this sit on the top shelf (shelves.js rows at 0.08 and 4.28).
const TOP_SHELF_Y = 2;
// How far from facing the camera the ghost looks away (toward the window),
// and never further than MAX_TURN from where it stood.
const DEG = Math.PI / 180;
const LOOK_AWAY = 55 * DEG;
const MAX_TURN = 80 * DEG;

export function bindShelf(room, camera, random = Math.random) {
  return { ...bindBooks(room, random), ...bindGhost(room, camera) };
}

// The books on the top shelf, which the room view sees from below: one of
// them comes out and tips forward about its bottom front edge, so the
// movement reads from the front, not only in depth.
function bindBooks(room, random) {
  const books = room.getObjectByName('shelf-books');
  const base = new THREE.Matrix4();
  const top = [];
  for (let i = 0; i < books.count; i++) {
    books.getMatrixAt(i, base);
    if (base.elements[13] > TOP_SHELF_Y) top.push(i);
  }
  const moved = new THREE.Matrix4();
  const tip = new THREE.Matrix4();
  const at = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3() };
  let index = -1;
  return {
    bookSlide(v) {
      if (index < 0) {
        if (v === 0 || !top.length) return;
        index = top[Math.min(top.length - 1, Math.floor(random() * top.length))];
        books.getMatrixAt(index, base);
        base.decompose(at.p, at.q, at.s);
      }
      if (v === 0) {
        books.setMatrixAt(index, base);
        index = -1;
      } else {
        // About the bottom front edge, then out of the shelf.
        const edgeZ = at.p.z + at.s.z / 2;
        moved.makeTranslation(0, at.p.y, SLIDE * v + edgeZ)
          .multiply(tip.makeRotationX(TIP * v))
          .multiply(tip.makeTranslation(0, -at.p.y, -edgeZ))
          .multiply(base);
        books.setMatrixAt(index, moved);
      }
      books.instanceMatrix.needsUpdate = true;
    },
  };
}

function bindGhost(room, camera) {
  const ghost = room.getObjectByName('shelf-ghost');
  const body = ghost.children.find((mesh) => mesh.material.color.r > 0.5);
  body.material = body.material.clone();
  const white = body.material.color.clone();
  const at = new THREE.Vector3();
  const eye = new THREE.Vector3();
  let turn = null; // { from, to } while turning
  return {
    // 0 is where it stood (facing the camera), 1 looking at the window: the
    // snap back from 1 to 0 is its stare.
    ghostTurn(v) {
      if (v === 0) {
        if (turn) ghost.rotation.y = turn.from;
        turn = null;
        return;
      }
      if (!turn) {
        ghost.getWorldPosition(at);
        camera.getWorldPosition(eye);
        const face = Math.atan2(eye.x - at.x, eye.z - at.z);
        const from = ghost.rotation.y;
        turn = { from, to: from + THREE.MathUtils.clamp(face - LOOK_AWAY - from, -MAX_TURN, MAX_TURN) };
      }
      ghost.rotation.y = turn.from + (turn.to - turn.from) * v;
    },
    ghostShade: (v) => body.material.color.copy(white).multiplyScalar(v),
  };
}
