import * as THREE from 'three';
import { between } from '../../textures/canvas.js';
import { notebookTexture, polaroidTexture, magazineTexture, vhsLabelTexture } from '../../textures/props.js';
import { buildGhost, buildMug, mugGhost, mugGrin, buildVhs, buildPlant } from './small.js';

// Set dressing on and around the desk, placed after the room reference:
// the busy left (pumpkin on tapes, ghost mug, comic), the right (candy,
// pumpkin mug, notebook, polaroids). The patch where the warning note lands
// (x 1.25 … 2.55, z -2.4 … -1.3, src/reactions/note-fall.js) stays clear,
// beside the phone where the room and S04 views can see it.
// The front polaroid, whose photo the doorway haunt swaps (src/haunts/).
export const POLAROID = Object.freeze({ x: 2.5, z: 2.1, ry: 0.2, width: 0.8, depth: 0.96 });
// The candy bowl's inside: radius at each height, bottom to lip.
export const PROFILE = [[0, 0], [0.3, 0], [0.55, 0.1], [0.75, 0.38], [0.72, 0.4]];
// The sweet: a capsule lying along x, 0.24 long and 0.12 thick.
export const SWEET = Object.freeze({ radius: 0.06, length: 0.12 });
const HALF = SWEET.radius + SWEET.length / 2;
// The heap: layers of sweets from the floor up to a low mound over the rim.
const LAYER = 0.075;
const MOUND = Object.freeze({ edge: 0.4, peak: 0.52, radius: 0.74 });

// The bowl's inner radius at height y.
export function bowlRadius(y) {
  for (let i = 1; i < PROFILE.length; i++) {
    const [r0, y0] = PROFILE[i - 1];
    const [r1, y1] = PROFILE[i];
    if (y <= y1 && y1 > y0) return r0 + ((r1 - r0) * (Math.max(y, y0) - y0)) / (y1 - y0);
  }
  return PROFILE.at(-1)[0];
}

// How far from the middle a sweet lying along the wall at height y may sit:
// its round side must clear the sloping wall above and below its middle.
function snug(y) {
  let s = Infinity;
  // A tilt or a nudge can drop a sweet's end a little: check around y.
  for (let dy = -SWEET.radius - 0.015; dy <= SWEET.radius + 0.015 + 1e-9; dy += 0.005) {
    const ball = Math.sqrt(Math.max(0, SWEET.radius ** 2 - Math.max(0, Math.abs(dy) - 0.015) ** 2));
    s = Math.min(s, bowlRadius(y + dy) - ball);
  }
  // The sweet's ends sit a little further out than its middle.
  return Math.sqrt(Math.max(0, (s - 0.01) ** 2 - (SWEET.length / 2) ** 2));
}

// The heap's top surface at distance r from the bowl's middle.
const moundTop = (r) => MOUND.edge + (MOUND.peak - MOUND.edge) * Math.max(0, 1 - (r / MOUND.radius) ** 2);

// Every sweet in the bowl, relative to its middle, bottom layer first:
// { x, y, z, yaw, tilt, roll, shade }. Each layer is a ring of sweets lying
// end to end along the wall, so the heap meets the bowl with no dark gap,
// and a sunflower spiral of sweets at random angles inside it. Deeper
// sweets and those under the rim get darker: the shade the heap would cast
// on itself, painted into the colours (real shadows would cost the sweets
// a second draw call).
export function heapSweets() {
  let seed = 4013;
  const rand = (min, max) => {
    seed = (seed * 16807) % 2147483647;
    return min + ((seed - 1) / 2147483646) * (max - min);
  };
  const golden = Math.PI * (3 - Math.sqrt(5));
  const sweets = [];
  const add = (r, a, y, yaw, tilt) => {
    // One layer down from the top still shows through the gaps, darker.
    const depth = Math.max(0, moundTop(r) - y - LAYER);
    sweets.push({
      x: r * Math.cos(a),
      y,
      z: r * Math.sin(a),
      yaw,
      tilt,
      roll: rand(0, Math.PI),
      shade: Math.max(0.3, 1 - depth * 3.5) * (1 - 0.3 * (r / bowlRadius(y)) ** 3),
    });
  };
  for (let y = SWEET.radius + 0.03, layer = 0; y <= MOUND.peak; y += LAYER, layer++) {
    const dome = y > MOUND.edge ? MOUND.radius * Math.sqrt(1 - (y - MOUND.edge) / (MOUND.peak - MOUND.edge)) : Infinity;
    const ring = Math.min(snug(y), dome);
    const around = Math.floor((2 * Math.PI * ring) / (2 * HALF - 0.02));
    for (let k = 0; k < around; k++) {
      const a = (k * 2 * Math.PI) / around + layer * 0.9 + rand(-0.03, 0.03);
      // Along the wall: the long axis points around the bowl.
      add(ring, a, y + rand(-0.008, 0.008), Math.PI / 2 - a + rand(-0.05, 0.05), rand(-0.08, 0.08));
    }
    const reach = ring - 2 * SWEET.radius - 0.01;
    if (reach <= 0) continue;
    const count = Math.max(1, Math.round((Math.PI * reach * reach) / 0.024));
    for (let k = 0; k < count; k++) {
      const r = reach * Math.sqrt((k + 0.5) / count);
      add(r, k * golden + layer * 1.7, y + rand(-0.01, 0.01), rand(0, Math.PI), rand(-0.35, 0.35));
    }
  }
  return sweets;
}

const HEAP = heapSweets();

// The candy bowl: where it stands, its rim, and how many sweets sit in it
// (the first instances of the sweets' mesh).
export const BOWL = Object.freeze({ x: 2.5, z: -0.5, rim: 0.75, height: 0.4, inBowl: HEAP.length });

export function buildDeskSet(tier) {
  const group = new THREE.Group();
  const label = new THREE.MeshStandardMaterial({ map: vhsLabelTexture(), roughness: 0.7 });
  const place = (object, x, y, z, ry = 0) => {
    object.position.set(x, y, z);
    object.rotation.y = ry;
    group.add(object);
    return object;
  };

  for (let i = 0; i < 3; i++) place(buildVhs(label), -5.2 + between(-0.08, 0.08), i * 0.26, -1.3, 0.25 + between(-0.08, 0.08));
  place(buildVhs(label), -2.7, 0, 1.7, -0.35);
  place(buildMug(0xece2cb, mugGhost()), -3.7, 0, 0.4, 0.4);
  place(buildMug(0xec5109, mugGrin()), 4.1, 0, -0.5, -0.5);
  place(buildGhost(0.9), -1.95, 0, -1.6, 0.3);
  place(buildPlant(1.4), -5.6, 1.87, -3.15);

  place(flat(2.1, 2.8, magazineTexture(), 0.02), -4.7, 0, 2.0, 0.3);
  place(flat(1.6, 2.0, notebookTexture(), 0.06), 4.4, 0, 1.7, -0.35);
  place(spiral(), 4.4, 0, 1.7, -0.35);
  const photo = polaroidTexture();
  place(flat(POLAROID.width, POLAROID.depth, photo, 0.01), POLAROID.x, 0, POLAROID.z, POLAROID.ry);
  place(flat(0.8, 0.96, photo, 0.01), 3.0, 0.012, 2.3, -0.3);

  group.add(candy(tier.candies));
  return group;
}

// A sheet or thin booklet lying on the desk.
function flat(w, d, map, thickness) {
  const group = new THREE.Group();
  const top = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map, roughness: 0.8 }));
  top.rotation.x = -Math.PI / 2;
  top.position.y = thickness + 0.003;
  group.add(top);
  if (thickness > 0.03) {
    const block = new THREE.Mesh(new THREE.BoxGeometry(w, thickness, d), new THREE.MeshStandardMaterial({ color: 0xe0d4ba }));
    block.position.y = thickness / 2;
    group.add(block);
  }
  return group;
}

// Wire rings along the notebook's top edge: one instanced draw call.
function spiral() {
  const count = 12;
  const mesh = new THREE.InstancedMesh(
    new THREE.TorusGeometry(0.06, 0.012, 4, 10),
    new THREE.MeshStandardMaterial({ color: 0x9a9aa0, metalness: 1, roughness: 0.4 }),
    count,
  );
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) m.makeTranslation(-0.7 + (i * 1.4) / (count - 1), 0.07, -1.0), mesh.setMatrixAt(i, m);
  return mesh;
}

// Candy bowl heaped with wrapped sweets; loose ones scattered toward the phone.
// All sweets are one instanced mesh: one draw call however many there are.
function candy(count) {
  const group = new THREE.Group();
  const bowl = new THREE.Mesh(
    new THREE.LatheGeometry(PROFILE.map(([r, y]) => new THREE.Vector2(r, y)), 24),
    new THREE.MeshStandardMaterial({ color: 0x2a1a30, roughness: 0.3, side: THREE.DoubleSide }),
  );
  bowl.position.set(BOWL.x, 0, BOWL.z);
  group.add(bowl);

  const sweet = new THREE.CapsuleGeometry(SWEET.radius, SWEET.length, 2, 6);
  sweet.rotateZ(Math.PI / 2);
  const total = count + BOWL.inBowl;
  const mesh = new THREE.InstancedMesh(sweet, new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.4 }), total);
  const colours = [0xc0392b, 0xe8a33a, 0x7a3fa0, 0x2e8a5a, 0xd04a90].map((c) => new THREE.Color(c));
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const tint = new THREE.Color();
  HEAP.forEach((s, i) => {
    q.setFromEuler(e.set(s.roll, s.yaw, s.tilt, 'YZX'));
    mesh.setMatrixAt(i, m.compose(p.set(BOWL.x + s.x, s.y, BOWL.z + s.z), q, one));
    mesh.setColorAt(i, tint.copy(colours[i % colours.length]).multiplyScalar(s.shade));
  });
  // shortcut: the old ten bowl sweets drew 50 numbers from the room's shared
  // seed; drawing them still keeps the loose sweets, and all built after,
  // where they were. Drop it when the room's layout may move.
  for (let i = 0; i < 50; i++) between(0, 1);
  for (let i = BOWL.inBowl; i < total; i++) {
    p.set(between(1.4, 3.8), 0.06, between(0.3, 1.3));
    q.setFromEuler(e.set(0, between(0, Math.PI), 0));
    mesh.setMatrixAt(i, m.compose(p, q, one));
    mesh.setColorAt(i, colours[(i - BOWL.inBowl) % colours.length]);
  }
  // Found by name for the room item reaction: the sweets rattle and
  // one rolls off.
  mesh.name = 'candy';
  group.add(mesh);
  return group;
}
