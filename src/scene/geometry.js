import * as THREE from 'three';

// Small geometry helpers shared by the phone and the props.

// A closed outline through `points` ([x, y] pairs) with each corner rounded
// by up to `radius` (less where the edges are short).
export function roundedShape(points, radius) {
  const shape = new THREE.Shape();
  const n = points.length;
  const at = (i) => new THREE.Vector2(...points[(i + n) % n]);
  for (let i = 0; i < n; i++) {
    const prev = at(i - 1);
    const corner = at(i);
    const next = at(i + 1);
    const r = Math.min(radius, prev.distanceTo(corner) / 2, next.distanceTo(corner) / 2);
    const a = corner.clone().add(prev.clone().sub(corner).setLength(r));
    const b = corner.clone().add(next.clone().sub(corner).setLength(r));
    if (i === 0) shape.moveTo(a.x, a.y);
    else shape.lineTo(a.x, a.y);
    shape.quadraticCurveTo(corner.x, corner.y, b.x, b.y);
  }
  shape.closePath();
  return shape;
}

// Smooth vertex normals for a non-indexed geometry (extrusions), keeping
// edges sharper than `crease` radians hard.
export function smoothNormals(geometry, crease = 0.6) {
  const pos = geometry.attributes.position;
  const count = pos.count;
  const faceNormals = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    const n = new THREE.Vector3().subVectors(c, b).cross(a.clone().sub(b)).normalize();
    faceNormals.push(n, n, n);
  }
  const key = (i) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
  const shared = new Map();
  for (let i = 0; i < count; i++) {
    const k = key(i);
    if (!shared.has(k)) shared.set(k, []);
    shared.get(k).push(i);
  }
  const cos = Math.cos(crease);
  const normals = new Float32Array(count * 3);
  const sum = new THREE.Vector3();
  for (const group of shared.values()) {
    for (const i of group) {
      sum.set(0, 0, 0);
      for (const j of group) if (faceNormals[i].dot(faceNormals[j]) >= cos) sum.add(faceNormals[j]);
      sum.normalize();
      normals.set([sum.x, sum.y, sum.z], i * 3);
    }
  }
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return geometry;
}

// Bakes a static group into one mesh per material: dozens of props cost a
// handful of draw calls. Only for parts that never move on their own: a
// part marked `userData.live` (one that moves, like the shelf ghost) is
// kept whole, as its own object, where it stood.
export function mergeStatic(group, { castShadow = true, receiveShadow = true } = {}) {
  group.updateMatrixWorld(true);
  const inverse = group.matrixWorld.clone().invert();
  const byMaterial = new Map();
  const live = (o) => {
    for (let p = o; p && p !== group; p = p.parent) if (p.userData.live) return true;
    return false;
  };
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || live(o)) return;
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone());
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!byMaterial.has(o.material)) byMaterial.set(o.material, []);
    byMaterial.get(o.material).push(g);
  });
  const merged = new THREE.Group();
  for (const [material, geometries] of byMaterial) {
    const mesh = new THREE.Mesh(concat(geometries), material);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    merged.add(mesh);
  }
  // Instanced parts are already one draw call each; keep them as they are.
  const keep = [];
  group.traverse((o) => (o.isInstancedMesh || o.userData.live) && !live(o.parent) && keep.push(o));
  for (const o of keep) {
    o.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, o.parent.matrixWorld));
    merged.add(o);
  }
  for (const geometries of byMaterial.values()) geometries.forEach((g) => g.dispose());
  return merged;
}

function concat(geometries) {
  const names = ['position', 'normal', 'uv'];
  const total = geometries.reduce((n, g) => n + g.attributes.position.count, 0);
  const out = new THREE.BufferGeometry();
  for (const name of names) {
    const size = name === 'uv' ? 2 : 3;
    const array = new Float32Array(total * size);
    let offset = 0;
    for (const g of geometries) {
      array.set(g.attributes[name].array, offset);
      offset += g.attributes[name].count * size;
    }
    out.setAttribute(name, new THREE.BufferAttribute(array, size));
  }
  out.computeBoundingSphere();
  return out;
}
