import * as THREE from 'three';
import { between } from '../textures/canvas.js';
import { buildGhost, buildPlant } from './props/small.js';
import { buildPumpkin } from './props/pumpkin.js';
import { mergeStatic } from '../geometry.js';

// Narrow bookcase standing on the back of the desk, between the window and
// the corkboard: books and tapes as one instanced draw call, a small
// jack-o'-lantern, a ghost and a trailing plant on top.
export const SHELVES = { left: -1.45, right: -0.3, depth: 0.65, height: 5.6 };

export function buildShelves(m, wallFront, tier) {
  const group = new THREE.Group();
  const { left, right, depth, height } = SHELVES;
  const w = right - left;
  const cx = (left + right) / 2;
  const z = wallFront + depth / 2;
  const t = 0.08;
  const boards = [0, 1.4, 2.8, 4.2, height].map((y) => [w, t, depth, cx, y + t / 2, z]);
  boards.push([t, height, depth, left + t / 2, height / 2, z], [t, height, depth, right - t / 2, height / 2, z]);
  boards.push([w, height, 0.04, cx, height / 2, wallFront + 0.02]);
  for (const [bw, bh, bd, x, y, bz] of boards) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), m.honeyWood);
    board.position.set(x, y, bz);
    group.add(board);
  }

  group.add(books(tier.books, z));

  const pumpkin = buildPumpkin(0.28);
  pumpkin.position.set(cx + 0.1, 2.88 + 0.22, z + 0.05);
  group.add(pumpkin);
  group.userData.glow = pumpkin.userData.glow;

  // Its own two meshes (body, and the three face dots as one), kept out of
  // the shelves' merged mesh: it turns its head (src/haunts/).
  const ghost = mergeStatic(buildGhost(0.6), { castShadow: false, receiveShadow: false });
  ghost.position.set(cx - 0.1, 1.48, z + 0.08);
  ghost.name = 'shelf-ghost';
  ghost.userData.live = true;
  group.add(ghost);
  const plant = buildPlant(0.8);
  plant.position.set(cx, height + t, z);
  group.add(plant);
  return group;
}

// Books and tapes on shelves 1, 3 and 4, leaning a little, varied colours.
function books(count, z) {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  geometry.translate(0, 0.5, 0);
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ roughness: 0.75 }), count);
  const colours = [0x5a1e1e, 0x1e3a5a, 0x2e4a2a, 0x6a4a1a, 0x3a2a4a, 0x141216, 0x8a3a1a].map((c) => new THREE.Color(c));
  const rows = [0.08, 4.28];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  let i = 0;
  for (const y of rows) {
    let x = SHELVES.left + 0.1;
    while (i < count && x < SHELVES.right - 0.2) {
      const bw = between(0.06, 0.12);
      const bh = between(0.8, 1.15);
      q.setFromEuler(e.set(0, 0, between(-0.04, 0.04)));
      m.compose(new THREE.Vector3(x + bw / 2, y, z + between(-0.04, 0.04)), q, new THREE.Vector3(bw, bh, between(0.45, 0.55)));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, colours[i % colours.length]);
      x += bw + 0.01;
      i++;
    }
  }
  mesh.count = i;
  // Found by name for the room item reaction: one book slides out.
  mesh.name = 'shelf-books';
  return mesh;
}
