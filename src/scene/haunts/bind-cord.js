import * as THREE from 'three';

// Scene binding for the cord twitch (src/haunts/effects/cord-twitch.js).
// The phone's own coiled cord moves: each ring of its tube slides as one
// piece, so the wire keeps its round section. No new mesh, no draw call;
// the pose's numbers become an offset per ring, written into the cord's
// position buffer. See bind-desk.js for the contract.
//
// The rest positions and the per-ring weights exist only while the effect
// shows: rest() writes the rest back and lets both go.

// Full pull of the loop on the desk, in scene units (the body is 1.45
// wide), to the left and a little back, toward the desk's left side.
const PULL = 0.11;
const DIRECTION = new THREE.Vector3(-1, 0, -0.3).normalize();
// The loop's hop at its highest.
const HOP = 0.03;
// The cord's path height: the desk coil lies at 0.095, the hanging coil
// rises to the receiver at about 0.9 (phone/handset.js).
const DESK = 0.095;
const TOP = 0.9;
// The last share of the cord runs into the base and stays put.
const TAIL = 0.84;
// One coil turn is 16 rings (phone/handset.js STEPS_PER_TURN); the path's
// height is the ring height averaged over a turn.
const TURN = 16;

const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Per ring: how far it follows the pull (0 at the receiver and the base),
// how much it follows the late pull (the hanging coil) and the hop.
function ringWeights(position, rings, perRing) {
  const height = new Float32Array(rings);
  for (let i = 0; i < rings; i++) {
    let y = 0;
    for (let j = 0; j < perRing; j++) y += position.getY(i * perRing + j);
    height[i] = y / perRing;
  }
  const weights = new Float32Array(rings * 3);
  for (let i = 0; i < rings; i++) {
    let sum = 0;
    let n = 0;
    for (let k = Math.max(0, i - TURN / 2); k <= Math.min(rings - 1, i + TURN / 2); k++, n++) sum += height[k];
    const y = sum / n;
    const tail = 1 - smooth(TAIL, 1, i / (rings - 1));
    const up = (y - DESK) / (TOP - DESK);
    weights[i * 3] = (1 - smooth(0.05, 0.98, up)) * tail;
    weights[i * 3 + 1] = smooth(0.05, 0.6, up);
    weights[i * 3 + 2] = (1 - smooth(0.02, 0.3, up)) * tail;
  }
  return weights;
}

export function bindCord(phone, onShadow = () => {}) {
  const cord = phone.userData.cord;
  phone.updateMatrixWorld(true);
  const geometry = cord.geometry;
  const position = geometry.attributes.position;
  const perRing = geometry.parameters.radialSegments + 1;
  const rings = position.count / perRing;
  // In view: the cord's width and height plus the pull. The room camera
  // looks along z, so the part that runs back into the base, behind the
  // phone, does not decide it (a portrait phone frames the coil tightly).
  geometry.computeBoundingBox();
  const center = geometry.boundingBox.getCenter(new THREE.Vector3());
  const half = geometry.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const radius = Math.hypot(half.x, half.y) + PULL;

  let rest = null;
  let weights = null;
  let shown = false;
  const offset = new THREE.Vector3();

  function write(pull, late, hop) {
    const array = position.array;
    for (let i = 0; i < rings; i++) {
      const w = weights[i * 3];
      const lag = weights[i * 3 + 1];
      const side = PULL * w * (pull + (late - pull) * lag);
      offset.copy(DIRECTION).multiplyScalar(side);
      // Never below rest: the desk stays under the coil.
      offset.y = HOP * weights[i * 3 + 2] * Math.max(0, hop);
      for (let j = 0, v = i * perRing * 3; j < perRing; j++, v += 3) {
        array[v] = rest[v] + offset.x;
        array[v + 1] = rest[v + 1] + offset.y;
        array[v + 2] = rest[v + 2] + offset.z;
      }
    }
    position.needsUpdate = true;
    onShadow();
  }

  return {
    anchor: { center: cord.localToWorld(center), radius },
    apply({ pull, late, hop }) {
      if (!rest) {
        rest = position.array.slice();
        weights = ringWeights(position, rings, perRing);
      }
      shown = true;
      write(pull, late, hop);
    },
    rest() {
      if (!shown) return;
      position.array.set(rest);
      position.needsUpdate = true;
      onShadow();
      rest = null;
      weights = null;
      shown = false;
    },
  };
}
