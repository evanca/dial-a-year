import * as THREE from 'three';
import { areaAt } from '../../haunts/areas.js';

// Projects each haunt's object to the screen: the sites that
// haunts/areas.js divides the room between. A site's size is its anchor
// radius as seen from the camera; the telephone (the cord twitch) takes the
// whole phone's box, so the phone has ONE area. Pointer coordinates are CSS
// pixels from the canvas's top left.
export function createAreas({ camera, canvas, phone, bindings, ids, phoneId = 'cord-twitch' }) {
  const v = new THREE.Vector3();
  const w = new THREE.Vector3();
  const box = new THREE.Box3();

  const toScreen = (p) => {
    p.project(camera);
    return { x: ((p.x + 1) / 2) * canvas.clientWidth, y: ((1 - p.y) / 2) * canvas.clientHeight };
  };
  const inFront = (p) => v.copy(p).applyMatrix4(camera.matrixWorldInverse).z < 0;

  // One site per anchor: a haunt on two objects (the pumpkins) has two.
  function site(id, binding, { center, radius }) {
    let world = center;
    let reach = radius;
    if (id === phoneId) {
      box.setFromObject(phone);
      world = box.getCenter(new THREE.Vector3());
      reach = box.getSize(w).length() / 2;
    }
    if (!inFront(world)) return null;
    const dist = -v.z;
    const at = toScreen(v.copy(world));
    const pxPerUnit = canvas.clientHeight / 2 / (Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * dist);
    return { id, ...at, r: reach * pxPerUnit };
  }

  function sites() {
    camera.updateMatrixWorld();
    return ids.flatMap((id) => {
      const binding = bindings.get(id);
      return binding ? [binding.anchor, ...(binding.areaAnchors ?? [])].map((anchor) => site(id, binding, anchor)) : [];
    }).filter(Boolean);
  }
  return {
    sites,
    at(event) {
      const rect = canvas.getBoundingClientRect();
      return areaAt(sites(), event.clientX - rect.left, event.clientY - rect.top);
    },
  };
}
