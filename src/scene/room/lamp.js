import * as THREE from 'three';
import { shadeTexture } from '../textures/fabric.js';
import { roundedShape } from '../geometry.js';

// Where the bulb hangs: over the desk, a little behind and right of the phone.
export const LAMP = new THREE.Vector3(0.3, 5.5, -0.6);
export const CEILING_Y = 9.5;

// Hanging fringed lamp (mesh/lamp): a scalloped fabric bell lit from inside,
// a bare warm bulb, a bead fringe and a brass moon and star on chains.
// `glow` lists the materials whose light follows the lamp's strength.
export function buildLamp(m, tier) {
  const group = new THREE.Group();
  group.position.copy(LAMP);

  const map = shadeTexture();
  const shade = new THREE.MeshStandardMaterial({
    map,
    emissive: 0xffa060,
    emissiveMap: map,
    emissiveIntensity: 2.2,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  group.add(new THREE.Mesh(shadeGeometry(), shade));

  const bulb = new THREE.MeshStandardMaterial({ color: 0xf2d9b5, emissive: 0xffd9a8, emissiveIntensity: 12 });
  const bulbMesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), bulb);
  bulbMesh.position.y = 0.05;
  group.add(bulbMesh);

  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, CEILING_Y - LAMP.y, 6), m.darkWood);
  cord.position.y = (CEILING_Y - LAMP.y) / 2 + 0.5;
  group.add(cord);

  group.add(fringe(tier.fringe));
  for (const [x, z, shape] of [[-0.6, 0.35, moon()], [0.55, 0.4, star()]]) {
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 4), m.brass);
    chain.position.set(x, -0.3, z);
    const charm = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1 }),
      m.brass,
    );
    charm.position.set(x, -0.68, z);
    group.add(chain, charm);
  }

  group.traverse((o) => {
    if (o.isMesh) o.castShadow = false;
  });
  group.userData.glow = [
    { material: bulb, base: bulb.emissiveIntensity },
    { material: shade, base: shade.emissiveIntensity },
  ];
  return group;
}

// A bell: narrow crown, flared skirt, scalloped hem (8 scallops).
function shadeGeometry() {
  const profile = [
    [0.2, 0.62], [0.32, 0.58], [0.5, 0.42], [0.72, 0.18], [0.86, 0.02], [0.9, -0.04],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const geometry = new THREE.LatheGeometry(profile, 64);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > 0.05) continue;
    const a = Math.atan2(pos.getZ(i), pos.getX(i));
    pos.setY(i, y - 0.12 * Math.abs(Math.sin(a * 4)));
  }
  geometry.computeVertexNormals();
  return geometry;
}

// Bead fringe along the hem: one instanced draw call.
function fringe(count) {
  const geometry = new THREE.CylinderGeometry(0.012, 0.012, 0.22, 4);
  geometry.translate(0, -0.11, 0);
  const material = new THREE.MeshStandardMaterial({ color: 0xffb070, emissive: 0x803010, emissiveIntensity: 0.6, roughness: 0.6 });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const y = -0.04 - 0.12 * Math.abs(Math.sin(a * 4));
    matrix.makeTranslation(Math.cos(a) * 0.89, y, Math.sin(a) * 0.89);
    mesh.setMatrixAt(i, matrix);
  }
  return mesh;
}

function moon() {
  const s = new THREE.Shape();
  s.absarc(0, 0, 0.13, Math.PI * 0.3, Math.PI * 1.7, false);
  s.absarc(0.06, 0, 0.1, Math.PI * 1.6, Math.PI * 0.4, true);
  return s;
}

function star() {
  const points = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 0.055 : 0.14;
    points.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return roundedShape(points, 0.01);
}
