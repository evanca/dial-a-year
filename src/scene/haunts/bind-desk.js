import * as THREE from 'three';
import { POLAROID } from '../room/props/desk-set.js';
import { doorwayPolaroid } from './art-photo.js';

// Scene binding for the polaroid haunt: it turns an effect's pose
// (src/haunts/effects/) into what the room shows, and rest() puts it back.
// Hidden at rest, so they cost no draw call until they play.

// The doorway photo lies on the front polaroid, just above it, and shows
// only while swapped. The swaps ride a soft dip of the hanging lamp.
export function bindPolaroid(room, lights, rest) {
  const { x, z, ry, width, depth } = POLAROID;
  const photo = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshStandardMaterial({ map: doorwayPolaroid(), roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  photo.rotation.x = -Math.PI / 2;
  photo.position.y = 0.016;
  const holder = new THREE.Group();
  holder.position.set(x, 0, z);
  holder.rotation.y = ry;
  holder.add(photo);
  holder.visible = false;
  room.add(holder);
  // The lamp's rest strength, taken once in main.js before the room was
  // blacked, so a dip the lamp reaction has on it cannot be saved as rest.
  const lampBase = rest.lamp;
  const half = width / 2;
  return {
    anchor: { center: new THREE.Vector3(x, 0, z), radius: 0.6 },
    // The two ends of the photo's width, for the ≥ 60 px check.
    edges: [new THREE.Vector3(x - half, 0, z), new THREE.Vector3(x + half, 0, z)],
    apply({ swapped, lamp }) {
      holder.visible = swapped;
      lights.lamp.intensity = lampBase * lamp;
    },
    rest() {
      holder.visible = false;
      lights.lamp.intensity = lampBase;
    },
  };
}
