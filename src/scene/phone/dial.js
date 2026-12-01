import * as THREE from 'three';
import { dialPlateTexture } from '../textures/dial.js';
import {
  PLATE_RADIUS, HOLE_RING_RADIUS, HOLE_RADIUS, CARD_RADIUS, STOP_ANGLE, DIGITS, holeAngle,
} from './dial-layout.js';

// Rotary dial facing +Z: off-white number card (dark numerals), brushed
// nickel finger wheel with ten holes, silver centre disc with the exchange
// label, and a small metal finger stop.
export function buildDial(m) {
  const dial = new THREE.Group();

  const mount = new THREE.Mesh(new THREE.CylinderGeometry(PLATE_RADIUS + 0.03, PLATE_RADIUS + 0.06, 0.28, 64), m.plastic);
  mount.rotation.x = Math.PI / 2;
  mount.position.z = -0.14;
  dial.add(mount);

  const plateMap = dialPlateTexture();
  const plate = new THREE.Mesh(
    new THREE.CircleGeometry(PLATE_RADIUS, 96),
    // Mostly self-lit, so the amber lamp and violet window shade the card
    // a little but never turn it peach: it stays off-white.
    new THREE.MeshStandardMaterial({
      color: 0x6e6e6e, map: plateMap, emissive: 0xffffff, emissiveMap: plateMap, emissiveIntensity: 0.62, roughness: 0.7,
    }),
  );
  plate.position.z = 0.002;
  dial.add(plate);

  // The only moving part: turns clockwise (negative z) while dialling.
  const wheel = new THREE.Mesh(fingerWheelGeometry(), m.fingerWheel);
  wheel.position.z = 0.006;
  dial.add(wheel);
  dial.userData.wheel = wheel;

  // Flat brushed-metal centre disc in a thin raised collar; it stays still
  // while the wheel turns under its edge.
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(DISC_RADIUS, DISC_RADIUS, 0.014, 64), m.silver);
  disc.rotation.x = Math.PI / 2;
  disc.position.z = 0.045;
  dial.add(disc);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(DISC_RADIUS, 0.009, 8, 64), m.metal);
  collar.position.z = 0.052;
  dial.add(collar);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(PLATE_RADIUS + 0.01, 0.024, 12, 96), m.plastic);
  rim.position.z = 0.01;
  dial.add(rim);

  dial.add(fingerStop(m));
  return dial;
}

// Centre disc: larger than the wheel's centre opening, reaching almost to
// the holes (phone reference).
const DISC_RADIUS = 0.232;

function fingerWheelGeometry() {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, PLATE_RADIUS - 0.012, 0, Math.PI * 2, false);

  DIGITS.forEach((_, i) => {
    const a = holeAngle(i);
    const hole = new THREE.Path();
    hole.absarc(Math.cos(a) * HOLE_RING_RADIUS, Math.sin(a) * HOLE_RING_RADIUS, HOLE_RADIUS, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  });
  const centre = new THREE.Path();
  centre.absarc(0, 0, CARD_RADIUS + 0.005, 0, Math.PI * 2, true);
  shape.holes.push(centre);

  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 3,
    curveSegments: 48,
  });
}

// Finger stop at about four o'clock, past the 0 hole: a thin, short metal
// strip fixed just outside the wheel that curls up over its edge and ends
// just over the outer edge of the hole ring, where the finger meets it. A
// flattened tube, rounded at the tip.
const STOP_WIRE = 0.007;

function fingerStop(m) {
  const at = (r, z) => new THREE.Vector3(Math.cos(STOP_ANGLE) * r, Math.sin(STOP_ANGLE) * r, z);
  const tip = at(HOLE_RING_RADIUS + HOLE_RADIUS - 0.012, 0.044);
  const curve = new THREE.CatmullRomCurve3([
    at(PLATE_RADIUS + 0.03, 0.0),
    at(PLATE_RADIUS + 0.008, 0.038),
    at(PLATE_RADIUS - 0.025, 0.047),
    tip,
  ]);
  const geometry = new THREE.TubeGeometry(curve, 20, STOP_WIRE, 10);
  flatten(geometry, 1.7);
  const stop = new THREE.Mesh(geometry, m.metal);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(STOP_WIRE, 10, 8), m.metal);
  cap.position.copy(tip);
  cap.rotation.z = STOP_ANGLE;
  cap.scale.set(1, 1.7, 1);
  const group = new THREE.Group();
  group.add(stop, cap);
  return group;
}

// Widens a tube across the stop (perpendicular to its radius) so it reads
// as a strip, keeping it thin in z.
function flatten(geometry, factor) {
  const across = new THREE.Vector3(-Math.sin(STOP_ANGLE), Math.cos(STOP_ANGLE), 0);
  const p = new THREE.Vector3();
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    p.addScaledVector(across, p.dot(across) * (factor - 1));
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  geometry.computeVertexNormals();
}
