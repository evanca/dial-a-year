import * as THREE from 'three';

// Where the coiled cord leaves the receiver (the mouthpiece end), in handset
// space. Reactions stretch a taut lead from here while the receiver lifts.
export const CORD_END = new THREE.Vector3(-1.05, 0.92, -0.03);

// Receiver resting on the cradle's fork, cups facing down: a long, thick,
// gently arched handle with a large bell cup at each end that hangs down and
// forward over the body's shoulders (phone reference).
export function buildHandset(m) {
  const handset = new THREE.Group();

  const handle = new THREE.Mesh(handleGeometry(), m.plastic);
  handle.scale.z = 1.1;
  handle.position.set(0, -0.03, -0.17);
  handset.add(handle);

  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * CUP_X, 0.97, -0.17);
    // Hanging straight down and tipped forward, face toward the desk.
    pivot.rotation.set(-0.35, 0, -side * 0.12, 'ZXY');
    const cup = new THREE.Mesh(cupGeometry(), m.plastic);
    cup.position.y = -CUP_LENGTH;
    pivot.add(cup);
    handset.add(pivot);
  }
  return handset;
}

const CUP_LENGTH = 0.46;
const CUP_X = 0.775;

// The handle: an arched bar, thickest in the middle where the hand grips it
// and tapering a little into the cups.
function handleGeometry() {
  const spine = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.86, 0.9, 0),
    new THREE.Vector3(-0.62, 1.04, 0),
    new THREE.Vector3(0, 1.095, 0),
    new THREE.Vector3(0.62, 1.04, 0),
    new THREE.Vector3(0.86, 0.9, 0),
  ]);
  const tubular = 48;
  const radial = 16;
  const geometry = new THREE.TubeGeometry(spine, tubular, 0.18, radial);
  const pos = geometry.attributes.position;
  const p = new THREE.Vector3();
  const centre = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.floor(i / (radial + 1)) / tubular;
    const taper = 1 - 0.25 * (2 * Math.abs(t - 0.5)) ** 2;
    spine.getPointAt(t, centre);
    p.fromBufferAttribute(pos, i).sub(centre).multiplyScalar(taper).add(centre);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// Earpiece / mouthpiece: a full, round-shouldered bell, nearly as wide at
// the handle as at the rounded rim around its flat face.
function cupGeometry() {
  const profile = [
    [0, 0.0],
    [0.25, 0.0],
    [0.29, 0.03],
    [0.305, 0.1],
    [0.305, 0.2],
    [0.295, 0.29],
    [0.27, 0.37],
    [0.235, CUP_LENGTH],
    // Closed, rounded top where the cup turns into the handle.
    [0.19, CUP_LENGTH + 0.05],
    [0.1, CUP_LENGTH + 0.08],
    [0, CUP_LENGTH + 0.09],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(profile, 40);
}

// The cord's own radius (the coil is much wider); the reactions' taut lead
// uses it too.
export const CORD_THICKNESS = 0.011;

// Coiled cord: one continuous helix of thin wire, its turns almost touching.
// A short plain lead leaves the mouthpiece, the coil hangs with a slight sag
// beside the phone's left side to the desk, loops round on the desk and runs
// back behind itself to the base.
const COIL_RADIUS = 0.08;
const PITCH = 0.023;
const LEAD = 0.035; // share of the path that is plain lead, not coil
const STEPS_PER_TURN = 16;

export function buildCord(m) {
  const path = new THREE.CatmullRomCurve3([
    // Starts inside the mouthpiece cup, so the lead grows out of it.
    CORD_END.clone().add(new THREE.Vector3(0.09, -0.02, 0)),
    CORD_END.clone(),
    new THREE.Vector3(-1.09, 0.8, 0.05),
    new THREE.Vector3(-1.15, 0.52, 0.17),
    new THREE.Vector3(-1.14, 0.25, 0.35),
    new THREE.Vector3(-1.09, 0.095, 0.48),
    new THREE.Vector3(-1.24, 0.095, 0.57),
    new THREE.Vector3(-1.47, 0.095, 0.18),
    new THREE.Vector3(-1.54, 0.095, -0.33),
    new THREE.Vector3(-1.44, 0.095, -0.58),
    new THREE.Vector3(-1.31, 0.095, -0.1),
    new THREE.Vector3(-1.18, 0.095, 0.2),
    new THREE.Vector3(-1.08, 0.095, -0.16),
    new THREE.Vector3(-1.12, 0.095, -0.64),
    new THREE.Vector3(-0.9, 0.095, -1.0),
  ]);

  const length = path.getLength();
  const steps = Math.round((length * (1 - LEAD)) / PITCH) * STEPS_PER_TURN;
  const frames = path.computeFrenetFrames(steps, false);
  const turnPerStep = (length / steps / PITCH) * Math.PI * 2;
  const points = [];
  let a = 0;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const centre = path.getPointAt(t);
    if (t > LEAD) a += turnPerStep * coilDensity(centre.y);
    const r = COIL_RADIUS * Math.min(1, Math.max(0, (t - LEAD) / 0.02));
    const offset = frames.normals[i].clone().multiplyScalar(Math.cos(a) * r)
      .add(frames.binormals[i].clone().multiplyScalar(Math.sin(a) * r));
    points.push(centre.add(offset));
  }
  const coil = new THREE.CatmullRomCurve3(points);
  // Fine arc-length table, so the tube's rings stay evenly spaced.
  coil.arcLengthDivisions = steps * 4;
  return new THREE.Mesh(new THREE.TubeGeometry(coil, steps, CORD_THICKNESS, 8), m.cord);
}

// Turns per unit length, relative to the coil at rest on the desk. The
// hanging coil carries its own weight, so it opens up towards the top: the
// sag, and the helix reads as one wire rather than a stack of rings.
const DESK_Y = 0.095;
const HANG_HEIGHT = 0.8;
const STRETCH = 0.35;

function coilDensity(y) {
  const up = Math.min(1, Math.max(0, (y - DESK_Y) / HANG_HEIGHT));
  return 1 - STRETCH * up;
}
