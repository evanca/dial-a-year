import * as THREE from 'three';
import { buildDial } from './dial.js';
import { DIAL_CENTER, DIAL_TILT } from './dial-layout.js';
import { buildHandset, buildCord } from './handset.js';
import { roundedShape, smoothNormals, mergeStatic } from '../geometry.js';

// Cream 1970s desk phone, shaped by overlaying renders on a reference
// photo: a rounded
// wedge body, wide at the base, with the dial filling its sloped front; the
// receiver lies in the hook-switch fork, its big cups hanging over scoops in
// the shoulders; a coiled cord. Units: the body is 1.45 wide at the
// base; the desk top is y = 0.
export function buildPhone(m) {
  const phone = new THREE.Group();
  const body = new THREE.Group();
  body.add(new THREE.Mesh(bodyGeometry(), m.plastic));
  const parts = { body: mergeStatic(body), cradle: mergeStatic(cradle(m)) };

  const dial = buildDial(m);
  dial.position.set(DIAL_CENTER.x, DIAL_CENTER.y, DIAL_CENTER.z);
  dial.rotation.x = -DIAL_TILT;
  phone.userData.dial = dial;

  parts.handset = buildHandset(m);
  phone.userData.handset = parts.handset;
  parts.cord = buildCord(m);
  phone.userData.cord = parts.cord;

  // Each mesh knows which part it belongs to (a review silhouette score
  // compares part by part); the dial counts as body.
  for (const [part, object] of Object.entries(parts)) {
    object.traverse((o) => (o.userData.part = part));
    phone.add(object);
  }
  dial.traverse((o) => (o.userData.part = 'body'));
  phone.add(dial);

  phone.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return phone;
}

// The bevel grows the outline by BEVEL on every side, so the profile is
// drawn that much inside the finished shape.
const BEVEL = 0.1;
// Width at the base. The dial (radius 0.48 with its collar) still fits the face.
const BODY_WIDTH = 1.45;

// Side profile (z forward, y up), extruded across x. The front face runs
// parallel to the dial, just behind its plate.
function bodyGeometry() {
  const n = [Math.cos(DIAL_TILT), Math.sin(DIAL_TILT)]; // face normal in (z, y)
  const along = [-Math.sin(DIAL_TILT), Math.cos(DIAL_TILT)];
  const inset = 0.05 + BEVEL;
  const face = (t) => [
    DIAL_CENTER.z + along[0] * t - n[0] * inset,
    DIAL_CENTER.y + along[1] * t - n[1] * inset,
  ];
  const profile = [
    [-0.9, BEVEL], [1.03, BEVEL], [1.03, 0.16], face(-0.6), face(0.42), [0.2, 0.66], [-0.55, 0.58], [-0.88, 0.38],
  ];
  const width = BODY_WIDTH - BEVEL * 2;
  const geometry = new THREE.ExtrudeGeometry(roundedShape(profile, 0.12), {
    depth: width,
    bevelEnabled: true,
    bevelThickness: BEVEL,
    bevelSize: BEVEL,
    bevelSegments: 4,
    curveSegments: 10,
  });
  geometry.rotateY(-Math.PI / 2);
  geometry.translate(width / 2, 0, 0);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    // Sides lean in toward the top.
    const x = pos.getX(i) * (1 - (0.22 * Math.max(0, y)) / 1.2);
    // Shoulder scoops: the top drops away outside the centre, so the
    // receiver's cups sit low in the body instead of on top of it.
    const scoop = smooth(0.3, 0.52, Math.abs(x)) * smooth(0.6, 0.98, y);
    pos.setXYZ(i, x, y - 0.2 * scoop, pos.getZ(i));
  }
  return smoothNormals(geometry, 0.7);
}

function smooth(edge0, edge1, v) {
  const t = Math.min(1, Math.max(0, (v - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Hook-switch fork between the cups: two tall rounded posts the receiver's
// handle rests on, and between them a recessed U slot with the wide plunger
// bar the receiver presses down.
export const CRADLE = { x: 0.385, base: 0.8, top: 1.02, z: -0.04 };

function cradle(m) {
  const group = new THREE.Group();
  const width = 0.16;
  const depth = 0.24;
  const bevel = 0.03;
  for (const side of [-1, 1]) {
    const half = width / 2 - bevel;
    const h = CRADLE.top - CRADLE.base - bevel;
    const outline = roundedShape([[-half, 0], [half, 0], [half, h], [-half, h]], 0.045);
    const post = new THREE.Mesh(
      new THREE.ExtrudeGeometry(outline, {
        depth: depth - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 6,
      }),
      m.plastic,
    );
    post.position.set(side * CRADLE.x, CRADLE.base, CRADLE.z - depth / 2 + bevel);
    group.add(post);
  }
  // The U: a low floor between the posts, its front wall flush with them.
  const span = CRADLE.x * 2 - width + 0.02;
  const floorTop = 0.85;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(span, floorTop - CRADLE.base, depth), m.plastic);
  floor.position.set(0, (floorTop + CRADLE.base) / 2, CRADLE.z);
  group.add(floor);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(span - 0.06, 0.006, depth - 0.06), m.blackPlastic);
  slot.position.set(0, floorTop + 0.003, CRADLE.z - 0.01);
  group.add(slot);
  const plunger = new THREE.Mesh(new THREE.BoxGeometry(span - 0.12, 0.08, 0.1), m.plastic);
  plunger.position.set(0, floorTop + 0.04, CRADLE.z + depth / 2 - 0.06);
  group.add(plunger);
  return group;
}
