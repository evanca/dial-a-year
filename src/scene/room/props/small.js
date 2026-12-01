import * as THREE from 'three';
import { between } from '../../textures/canvas.js';

// Small reusable props: ghost figurine, mugs with pencils, VHS tapes,
// a potted plant. Each returns a group in its own space, standing on y = 0.

const white = new THREE.MeshStandardMaterial({ color: 0xf0ece4, roughness: 0.45 });
const black = new THREE.MeshStandardMaterial({ color: 0x0c0a0c, roughness: 0.6 });
const pencils = [0xd8a23a, 0x3b5fa0, 0xc0392b, 0x2e6b3a, 0xe8c547]
  .map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));

// Ghost figurine: a draped sheet with two dark eyes and an open mouth.
export function buildGhost(height = 0.8) {
  const s = height;
  const group = new THREE.Group();
  const profile = [[0.32, 0], [0.3, 0.08], [0.27, 0.45], [0.24, 0.65], [0.16, 0.85], [0, 0.92]]
    .map(([r, y]) => new THREE.Vector2(r * s, y * s));
  const body = new THREE.LatheGeometry(profile, 24);
  const pos = body.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) > 0.1 * s) continue;
    const a = Math.atan2(pos.getZ(i), pos.getX(i));
    pos.setY(i, pos.getY(i) + 0.04 * s * Math.abs(Math.sin(a * 3)));
  }
  body.computeVertexNormals();
  group.add(new THREE.Mesh(body, white));
  for (const [x, y, r] of [[-0.08, 0.66, 0.045], [0.08, 0.66, 0.045], [0, 0.5, 0.05]]) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(r * s, 8, 6), black);
    dot.scale.z = 0.4;
    dot.position.set(x * s, y * s, 0.25 * s);
    group.add(dot);
  }
  return group;
}

// A mug with a few pencils standing in it and an optional raised motif.
export function buildMug(color, motif) {
  const group = new THREE.Group();
  const glaze = new THREE.MeshStandardMaterial({ color, roughness: 0.35 });
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.3, 0.7, 20, 1, true), glaze);
  cup.position.y = 0.35;
  cup.material.side = THREE.DoubleSide;
  group.add(cup);
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.3, 20), glaze);
  bottom.rotation.x = -Math.PI / 2;
  bottom.position.y = 0.02;
  group.add(bottom);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 8, 16, Math.PI), glaze);
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(0.32, 0.38, 0);
  group.add(handle);
  if (motif) group.add(motif);
  for (let i = 0; i < 5; i++) {
    const pencil = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.0, 6), pencils[i]);
    const a = (i / 5) * Math.PI * 2;
    pencil.position.set(Math.cos(a) * 0.12, 0.7, Math.sin(a) * 0.12);
    pencil.rotation.set(between(-0.25, 0.25), 0, between(-0.25, 0.25));
    group.add(pencil);
  }
  return group;
}

// Ghost face for the cream mug, pumpkin grin for the orange one.
export function mugGhost() {
  const g = buildGhost(0.32);
  g.position.set(0, 0.2, 0.25);
  g.scale.z = 0.25;
  return g;
}

export function mugGrin() {
  const group = new THREE.Group();
  for (const x of [-0.1, 0.1]) {
    const eye = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.08, 3), black);
    eye.position.set(x, 0.45, 0.31);
    eye.rotation.x = Math.PI / 2;
    eye.scale.z = 0.3;
    group.add(eye);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 4, 12, Math.PI), black);
  mouth.rotation.z = Math.PI;
  mouth.position.set(0, 0.3, 0.31);
  group.add(mouth);
  return group;
}

// A VHS cassette in its sleeve, lying flat; spine label toward +z.
export function buildVhs(labelMaterial) {
  const group = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.26, 1.05), black);
  box.position.y = 0.13;
  group.add(box);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.2), labelMaterial);
  label.position.set(0, 0.13, 0.53);
  group.add(label);
  return group;
}

// Potted plant: terracotta pot and a fan of leaves.
export function buildPlant(scale = 1) {
  const group = new THREE.Group();
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.22, 0.45, 12),
    new THREE.MeshStandardMaterial({ color: 0x8a4a2a, roughness: 0.8 }),
  );
  pot.position.y = 0.22;
  group.add(pot);
  const leaf = new THREE.MeshStandardMaterial({ color: 0x2f4a26, roughness: 0.7, side: THREE.DoubleSide });
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.14, 0.3, 0, 0.6);
  shape.quadraticCurveTo(-0.14, 0.3, 0, 0);
  const geometry = new THREE.ShapeGeometry(shape, 4);
  for (let i = 0; i < 9; i++) {
    const blade = new THREE.Mesh(geometry, leaf);
    blade.position.y = 0.42;
    blade.rotation.set(between(-0.9, 0.9), (i / 9) * Math.PI * 2, between(-0.9, 0.9));
    blade.scale.setScalar(between(0.8, 1.3));
    group.add(blade);
  }
  group.scale.setScalar(scale);
  return group;
}
