import * as THREE from 'three';
import { sphereInside, screenWidth, MIN_PHOTO_PX } from '../../haunts/view.js';
import { bindPolaroid } from './bind-desk.js';
import { bindGhost, bindLava, bindHandprint } from './bind-room.js';
import { bindTv } from './bind-tv.js';
import { bindCrawlingHand } from './bind-hand.js';
import { bindCord } from './bind-cord.js';
import { bindEyes } from './bind-eyes.js';
import { bindPumpkin } from './bind-pumpkin.js';

// Every haunt's scene binding, by effect id, with its view check: the whole
// effect inside the camera frame (and the polaroid ≥ 60 px wide).
export function createHauntBindings({ room, phone, lights, camera, canvas, onShadow, restLevels, tier = null }) {
  room.updateMatrixWorld(true);
  const bindings = {
    'tv-silhouette': bindTv(room),
    'shelf-ghost': bindGhost(room),
    handprint: bindHandprint(room),
    'lava-face': bindLava(room),
    polaroid: bindPolaroid(room, lights, restLevels),
    'crawling-hand': bindCrawlingHand(room),
    'cord-twitch': bindCord(phone, onShadow),
    eyes: bindEyes(room, { phone, camera, cheap: tier?.hauntTier === 'low' }),
    'pumpkin-flame': bindPumpkin(room, camera, lights),
  };

  const frustum = new THREE.Frustum();
  const matrix = new THREE.Matrix4();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  function inView(id) {
    const binding = bindings[id];
    if (!binding) return false;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const { center, radius } = binding.anchor;
    if (!sphereInside(frustum.planes, center, radius)) return false;
    if (!binding.edges) return true;
    a.copy(binding.edges[0]).project(camera);
    b.copy(binding.edges[1]).project(camera);
    return screenWidth(a, b, canvas.clientWidth) >= MIN_PHOTO_PX;
  }

  return {
    get: (id) => bindings[id] ?? null,
    inView,
    restAll() {
      for (const binding of Object.values(bindings)) binding.rest();
    },
  };
}
