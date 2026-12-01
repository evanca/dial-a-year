import * as THREE from 'three';
import { BOWL } from '../props/desk-set.js';

// Scene binding for the candy bowl. The sweets are one instanced
// mesh (desk-set.js), so every move is a change of instance matrices and
// costs no draw call.
//
// candyRattle  the sweets still in the bowl jostle (tilt and hop a little)
// candyRoll    one sweet climbs the rim, drops to the desk and rolls away,
//              rolling about its long axis; when the channel drops back to
//              0 after the sweet arrived, it stays where it stopped. Eased
//              back early (an interrupt), it goes back into the bowl.
// candyShade   every sweet darkens (reduced motion)
//
// At most MAX_ROLLED sweets ever leave the bowl; after that it only rattles.

const MAX_ROLLED = 4;
// The way off: toward the front right, clear of the phone and of the
// patch where the warning note lands (desk-set.js).
const WAY = new THREE.Vector3(0.6, 0, 0.8).normalize();
const RIM = new THREE.Vector3(BOWL.x, BOWL.height + 0.06, BOWL.z).addScaledVector(WAY, BOWL.rim - 0.03);
const DROP = new THREE.Vector3(BOWL.x, 0.06, BOWL.z).addScaledVector(WAY, BOWL.rim + 0.2);
const STOP = new THREE.Vector3(BOWL.x, 0.06, BOWL.z).addScaledVector(WAY, BOWL.rim + 1.0);
const RADIUS = 0.06;
// The long axis lies across the way, so the sweet rolls about it.
const ACROSS = new THREE.Vector3(WAY.z, 0, -WAY.x);
const LYING = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), ACROSS);
const PATH = RIM.distanceTo(DROP) + DROP.distanceTo(STOP);

export function bindCandy(room) {
  const candy = room.getObjectByName('candy');
  const inBowl = Math.min(BOWL.inBowl, candy.count);
  const base = Array.from({ length: candy.count }, (_, i) => {
    const m = new THREE.Matrix4();
    candy.getMatrixAt(i, m);
    return m;
  });
  // Each sweet's own jostle direction, fixed so a rattle looks the same.
  const jostle = Array.from({ length: inBowl }, (_, i) => [Math.sin(i * 2.1), Math.cos(i * 1.3), 0.5 + 0.5 * Math.sin(i * 3.7)]);
  const rolled = new Set();
  // The sweets that roll off come from the top of the heap, on the side of
  // the way off, so none passes through the others.
  const order = base.slice(0, inBowl).map((b, i) => {
    const at = new THREE.Vector3().setFromMatrixPosition(b);
    return { i, score: at.y + 0.3 * ((at.x - BOWL.x) * WAY.x + (at.z - BOWL.z) * WAY.z) };
  }).sort((a, b) => b.score - a.score).map(({ i }) => i);
  const colour = candy.material.color.clone();
  const m = new THREE.Matrix4();
  const tilt = new THREE.Euler();
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const roll = new THREE.Quaternion();
  const start = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3() };
  let rattle = 0;
  let rolling = -1;
  let last = 0;

  const at = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3() };
  const jolt = new THREE.Quaternion();
  function writeRattle() {
    for (let i = 0; i < inBowl; i++) {
      if (rolled.has(i) || i === rolling) continue;
      if (rattle === 0) {
        candy.setMatrixAt(i, base[i]);
        continue;
      }
      const [a, b, hop] = jostle[i];
      base[i].decompose(at.p, at.q, at.s);
      jolt.setFromEuler(tilt.set(0.3 * a * rattle, 0.5 * b * rattle, 0));
      at.p.y += 0.03 * hop * Math.abs(rattle);
      candy.setMatrixAt(i, m.compose(at.p, jolt.multiply(at.q), at.s));
    }
    candy.instanceMatrix.needsUpdate = true;
  }

  function place(k) {
    if (k < 0.3) {
      const s = k / 0.3;
      p.lerpVectors(start.p, RIM, s);
      p.y += Math.sin(Math.PI * s) * 0.08;
      q.slerpQuaternions(start.q, LYING, s);
    } else {
      const s = (k - 0.3) / 0.7;
      if (s < 0.25) {
        const f = s / 0.25;
        p.lerpVectors(RIM, DROP, f);
        p.y = RIM.y + (DROP.y - RIM.y) * f * f;
      } else {
        p.lerpVectors(DROP, STOP, 1 - (1 - (s - 0.25) / 0.75) ** 2);
      }
      q.copy(LYING);
    }
    const travelled = k * PATH;
    roll.setFromAxisAngle(ACROSS, travelled / RADIUS);
    q.premultiply(roll);
    candy.setMatrixAt(rolling, m.compose(p, q, start.s));
    candy.instanceMatrix.needsUpdate = true;
  }

  function pickSweet() {
    if (rolled.size >= MAX_ROLLED) return -1;
    for (const i of order) if (!rolled.has(i)) return i;
    return -1;
  }

  return {
    candyRattle(v) {
      rattle = v;
      writeRattle();
    },
    candyRoll(v) {
      const arrived = v === 0 && last >= 0.9;
      last = v;
      if (rolling < 0) {
        if (v === 0) return;
        rolling = pickSweet();
        if (rolling < 0) return;
        base[rolling].decompose(start.p, start.q, start.s);
      }
      if (arrived) {
        place(1);
        candy.getMatrixAt(rolling, base[rolling]);
        rolled.add(rolling);
        rolling = -1;
        return;
      }
      if (v === 0) {
        candy.setMatrixAt(rolling, base[rolling]);
        candy.instanceMatrix.needsUpdate = true;
        rolling = -1;
        return;
      }
      place(v);
    },
    candyShade: (v) => candy.material.color.copy(colour).multiplyScalar(v),
  };
}
