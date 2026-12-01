import * as THREE from 'three';
import { wallTexture, floorTexture, deskWoodTexture } from '../textures/room.js';
import { WINDOW } from './window.js';
import { CEILING_Y } from './lamp.js';

export const WALL_Z = -3.5;
export const WALL_THICKNESS = 0.2;
const FLOOR_Y = -4.2;

// Room shell (mesh/room_shell): back wall with the window opening, side
// walls, floor and ceiling. One wall material, mapped in world units so the
// four pieces around the window line up without seams. The doorway is
// behind the camera and not built.
export function buildShell() {
  const group = new THREE.Group();
  const map = wallTexture();
  const wall = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.8, roughness: 0.92 });
  const { left, right, bottom, top } = WINDOW;
  const front = WALL_Z + WALL_THICKNESS / 2;
  const pieces = [
    [-12, left, FLOOR_Y, CEILING_Y],
    [right, 12, FLOOR_Y, CEILING_Y],
    [left, right, FLOOR_Y, bottom],
    [left, right, top, CEILING_Y],
  ];
  for (const [x0, x1, y0, y1] of pieces) {
    const plane = worldMapped(new THREE.PlaneGeometry(x1 - x0, y1 - y0), (x0 + x1) / 2, (y0 + y1) / 2, 2.4);
    const mesh = new THREE.Mesh(plane, wall);
    mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, front);
    group.add(mesh);
  }
  // Window reveal: the wall's thickness around the opening.
  for (const [w, h, x, y] of [
    [right - left, WALL_THICKNESS, (left + right) / 2, top],
    [WALL_THICKNESS, top - bottom, left, (top + bottom) / 2],
    [WALL_THICKNESS, top - bottom, right, (top + bottom) / 2],
  ]) {
    const reveal = new THREE.Mesh(new THREE.BoxGeometry(w, h, WALL_THICKNESS), wall);
    reveal.position.set(x, y, WALL_Z);
    group.add(reveal);
  }
  for (const side of [-1, 1]) {
    const plane = worldMapped(new THREE.PlaneGeometry(16, CEILING_Y - FLOOR_Y), 0, 0, 2.4);
    const mesh = new THREE.Mesh(plane, wall);
    mesh.rotation.y = -side * Math.PI / 2;
    mesh.position.set(side * 12, (CEILING_Y + FLOOR_Y) / 2, front + 8);
    group.add(mesh);
  }

  const floorMap = floorTexture();
  floorMap.repeat.set(4, 4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshStandardMaterial({ map: floorMap, roughness: 0.6 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, FLOOR_Y, front + 12);
  group.add(floor);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshStandardMaterial({ color: 0x1a2a30, roughness: 1 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, CEILING_Y, front + 12);
  group.add(ceiling);

  group.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true;
  });
  return group;
}

// Aged desk (mesh/wood_desk): thick top with a rounded front lip, an apron
// with two drawers and brass pulls.
export function buildDesk(m) {
  const group = new THREE.Group();
  const map = deskWoodTexture();
  map.repeat.set(1.6, 1);
  const wood = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.6, roughness: 0.42 });

  const top = new THREE.Mesh(new THREE.BoxGeometry(13, 0.4, 6.2), wood);
  top.position.set(0, -0.2, -0.3);
  group.add(top);
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 13, 12, 1), wood);
  lip.rotation.z = Math.PI / 2;
  lip.position.set(0, -0.2, 2.8);
  group.add(lip);

  const apron = new THREE.Mesh(new THREE.BoxGeometry(12.4, 1.2, 0.2), wood);
  apron.position.set(0, -1.0, 2.5);
  group.add(apron);
  for (const x of [-3.2, 3.2]) {
    const drawer = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.8, 0.08), wood);
    drawer.position.set(x, -1.0, 2.64);
    group.add(drawer);
    const pull = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 8), m.brass);
    pull.rotation.z = Math.PI / 2;
    pull.position.set(x, -1.0, 2.74);
    group.add(pull);
  }
  group.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  return group;
}

// UVs from world position, so the texture tiles at `unit` per repeat.
function worldMapped(geometry, cx, cy, unit) {
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + cx) / unit, (pos.getY(i) + cy) / unit);
  return geometry;
}
