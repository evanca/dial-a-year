import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { staticTexture } from '../../textures/props.js';

// Small 90s CRT TV showing static: a deep rounded cabinet, a bulging screen
// glowing blue-white, a knob panel and rabbit-ear antennas.
export function buildCrt(m) {
  const group = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: 0x2a2a30, roughness: 0.5 });
  const cabinet = new THREE.Mesh(new RoundedBoxGeometry(1.9, 1.5, 1.5, 3, 0.1), shell);
  cabinet.position.y = 0.75;
  group.add(cabinet);

  const map = staticTexture();
  const screenMaterial = new THREE.MeshStandardMaterial({
    color: 0x101820,
    emissive: 0xffffff,
    emissiveMap: map,
    emissiveIntensity: 2.6,
    roughness: 0.2,
  });
  // Found by name for the creature in the static (src/haunts/).
  screenMaterial.name = 'crt-screen';
  const screen = new THREE.Mesh(screenGeometry(1.25, 1.0), screenMaterial);
  screen.position.set(-0.22, 0.78, 0.76);
  group.add(screen);

  const bezel = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.16, 0.04), m.blackPlastic);
  bezel.position.set(-0.22, 0.78, 0.74);
  group.add(bezel);

  for (const y of [1.15, 0.85, 0.55]) {
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 12), m.metal);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(0.72, y, 0.77);
    group.add(knob);
  }
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.2, 4), m.metal);
    ear.position.set(side * 0.3, 1.95, -0.1);
    ear.rotation.z = -side * 0.5;
    group.add(ear);
  }
  group.userData.glow = [{ material: screenMaterial, base: screenMaterial.emissiveIntensity, light: 'crt' }];
  // The practical light (high tier) stands for the screen's own glow, so it
  // sits at the screen, behind every point of the bulging glass. In front
  // of it, the glossy glass mirrored it, and its highlight sat on the shape
  // in the static and washed it out.
  group.userData.light = { position: new THREE.Vector3(-0.22, 0.78, 0.74), color: 0x557cba };
  return group;
}

// A plane that bulges toward the viewer, like old picture-tube glass.
function screenGeometry(w, h) {
  const geometry = new THREE.PlaneGeometry(w, h, 12, 10);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / (w / 2);
    const y = pos.getY(i) / (h / 2);
    pos.setZ(i, 0.06 * (1 - x * x) * (1 - y * y));
  }
  geometry.computeVertexNormals();
  return geometry;
}
