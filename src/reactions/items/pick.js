// Picking the room item under the pointer. The props are merged
// into a few meshes per material, so a raycast against them cannot say
// which prop it hit; each item is a hit box (or a few) in room space
// instead, and the nearest box along the pointer's ray wins. Pure math on
// plain numbers: no meshes, no draw calls, cheap enough for every hover.
//
//   ray    { origin: { x, y, z }, direction: { x, y, z } } (a THREE.Ray fits)
//   box    { min: [x, y, z], max: [x, y, z] }
//   items  [{ id, boxes: [box, …] }]

const AXES = ['x', 'y', 'z'];

// Distance along the ray to where it enters the box (0 if it starts inside),
// or Infinity when it misses. The slab method.
export function rayBoxDistance(ray, box) {
  let near = -Infinity;
  let far = Infinity;
  for (let i = 0; i < 3; i++) {
    const o = ray.origin[AXES[i]];
    const d = ray.direction[AXES[i]];
    const lo = box.min[i];
    const hi = box.max[i];
    if (Math.abs(d) < 1e-12) {
      if (o < lo || o > hi) return Infinity;
      continue;
    }
    let t1 = (lo - o) / d;
    let t2 = (hi - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    near = Math.max(near, t1);
    far = Math.min(far, t2);
    if (near > far) return Infinity;
  }
  if (far < 0) return Infinity;
  return Math.max(0, near);
}

// The id of the nearest item the ray enters before `before` (the distance
// to something that wins over the items, such as the phone), or null.
export function pickItem(ray, items, { before = Infinity } = {}) {
  let best = null;
  let bestDistance = before;
  for (const item of items) {
    for (const box of item.boxes) {
      const distance = rayBoxDistance(ray, box);
      if (distance < bestDistance) {
        best = item.id;
        bestDistance = distance;
      }
    }
  }
  return best;
}
