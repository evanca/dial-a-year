import * as THREE from 'three';

// Scene bindings for the shelf ghost and the lava lamp; the TV's is
// bind-tv.js, the window's bind-handprint.js. See bind-desk.js for the contract.

const byMaterialName = (room, name) => {
  let found = null;
  room.traverse((o) => {
    if (!found && o.isMesh && o.material?.name === name) found = o;
  });
  return found;
};

const sphereOf = (mesh) => {
  mesh.updateWorldMatrix(true, false);
  const sphere = mesh.geometry.boundingSphere.clone().applyMatrix4(mesh.matrixWorld);
  return { center: sphere.center, radius: sphere.radius };
};

// The shelf ghost is its own object (shelves.js); it turns about its axis.
export function bindGhost(room) {
  const ghost = room.getObjectByName('shelf-ghost');
  const base = ghost.rotation.y;
  const center = new THREE.Vector3();
  ghost.getWorldPosition(center);
  return {
    anchor: { center, radius: 0.4 },
    apply({ angle }) {
      ghost.rotation.y = base + angle;
    },
    rest() {
      ghost.rotation.y = base;
    },
  };
}

// The face lives in the glass's shader (room/lava-drift.js): uniforms, no
// extra draw call. The atlas (sprite frames 3 to 7, 640×256, 27 KB:
// each frame at the sprite's own size, about twice the glass on a laptop)
// is fetched once when the room binds. Its texture is made when the face
// starts, at full size on every tier (0.9 MB with mipmaps; the tier's
// texture scale would halve the glass's own pixels), filtered with
// mipmaps, and freed when the face ends. Until the picture is in, or if it
// fails, the shader draws a face of its own.
export const FACE_ATLAS_URL = new URL('../../../app/main/room/lava-face.webp', import.meta.url).href;

export function bindLava(room) {
  const glass = byMaterialName(room, 'lava-glass');
  const { face } = glass.material.userData;
  let picture = null;
  const attach = () => {
    if (face.atlas.value || !picture) return;
    const texture = new THREE.Texture(picture);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    face.atlas.value = texture;
    face.atlasOn.value = 1;
  };
  if (typeof Image !== 'undefined') {
    const img = new Image();
    img.decoding = 'async';
    // A face already showing (a held review frame) takes it on the next frame.
    img.onload = () => {
      picture = img;
      if (face.strength.value > 0) attach();
    };
    // A failed load leaves `picture` empty: the shader keeps its drawn face.
    img.onerror = () => {};
    img.src = FACE_ATLAS_URL;
  }
  const anchor = sphereOf(glass);
  return {
    anchor: { center: anchor.center, radius: Math.max(0.3, anchor.radius) },
    apply({ stage, strength }) {
      attach();
      face.stage.value = stage;
      face.strength.value = strength;
    },
    rest() {
      face.stage.value = 0;
      face.strength.value = 0;
      face.atlas.value?.dispose();
      face.atlas.value = null;
      face.atlasOn.value = 0;
    },
  };
}

// The window's handprint has its own file.
export { bindHandprint } from './bind-handprint.js';
