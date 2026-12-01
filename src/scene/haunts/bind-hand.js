import * as THREE from 'three';
import { PATH, SUNK_Y } from '../../haunts/effects/crawling-hand.js';
import { LAMP } from '../room/lamp.js';

// Scene binding for the crawling hand: ONE skinned mesh, so two draw calls in
// the browser (the skin material is transparent DoubleSide; Three.js renders
// that in two passes — back faces first, then front faces — for correct depth
// sorting) and no shadow caster. Everything is merged into it: a cupped palm with a domed
// back, knuckle bumps and soft bone ridges; four fingers of three knotty segments each
// and a thumb, every segment a lathe with a knob at the joint and a thin
// waist; dark, yellowed nails; a thin wrist into a ragged sleeve cuff; a
// sleeved forearm that reaches back to the desk's lip and an upper arm that
// drops from there into the dark; and a soft dark blob under the palm as the
// contact shadow. Built at setup (invisible) so the shader compiles early;
// made visible when the effect starts, parked invisible when it ends.
//
// Built palm down in its own space: fingers lead along -z, up is +y, the
// wrist trails along +z. Units are real ones at the room's scale (1 unit is
// about 14 cm), then scaled by HAND_SCALE.

export const HAND_SCALE = 1.84;

// Dead skin, ashen grey-brown: pale where it is pulled tight over bone, near
// black in the creases, with bruised and brown-green rotting patches. The
// shader (skinMaterial) reads these colours back: pale ones are ridges
// (sheen, warm rim), dark ones creases (sunk darker).
const SKIN = new THREE.Color(0x968878);
const STRETCHED = new THREE.Color(0xc4b39b); // over knuckles and bones
const CREASE = new THREE.Color(0x2a201b);
const BRUISE = new THREE.Color(0x4a3836); // darker bruised patches
const ROT = new THREE.Color(0x4c4430); // a little brown-green decay
const TIP = new THREE.Color(0x6a5c50);
const NAIL = new THREE.Color(0x4a3c26); // dark, a little yellowed
const NAIL_TIP = new THREE.Color(0x1e160e);
const CLOTH = new THREE.Color(0x221c1c);
const DARK = new THREE.Color(0x07060a);

// Blotchy bruises and rot over the skin: smooth value noise from the
// piece's position.
const mottle = (c, p, k = 1) => {
  const n = Math.sin(p.x * 41 + p.z * 17) * Math.sin(p.z * 37 - p.y * 23) + Math.sin(p.x * 13 - p.z * 29 + p.y * 31) * 0.5;
  const m = Math.sin(p.x * 23 - p.z * 11 + 2.1) * Math.sin(p.z * 19 + p.y * 7 + 0.7);
  c.lerp(BRUISE, Math.max(0, n) * 0.7 * k);
  return c.lerp(ROT, Math.max(0, m - 0.35) * 0.6 * k);
};

// The palm: a rounded-square dome (half width, half length, back height,
// underside depth, how much the underside cups up).
const PALM = { w: 0.27, d: 0.32, top: 0.1, bottom: 0.065, cup: 0.035, z: -0.01, p: 3.2 };

// Fingers, index first: knuckle (MCP) place on the palm, yaw (fanning), the
// three segment lengths (uneven, as on a real hand), the radius at the
// knuckle and a slight sideways bend at each joint, so no finger is
// straight. Thin: the flesh has dried back to the bone. Thumb last.
const FINGERS = [
  { at: [-0.19, 0.035, -0.29], yaw: 0.09, len: [0.31, 0.18, 0.15], r: 0.07, bend: [0.06, -0.09] },
  { at: [-0.065, 0.04, -0.315], yaw: 0.0, len: [0.35, 0.22, 0.14], r: 0.075, bend: [-0.05, 0.07] },
  { at: [0.06, 0.035, -0.3], yaw: -0.07, len: [0.3, 0.21, 0.13], r: 0.07, bend: [0.08, -0.04] },
  { at: [0.175, 0.02, -0.25], yaw: -0.16, len: [0.23, 0.16, 0.1], r: 0.062, bend: [-0.1, 0.06] },
  { at: [-0.23, -0.025, 0.0], yaw: 0.95, len: [0.19, 0.14, 0.11], r: 0.062, bend: [0.05, -0.05], thumb: true },
];
const SEGMENTS = 3;
// Joint angles about x (positive lifts the tip). At curl 0, then what each
// unit of curl adds; the solver picks the curl that sets the tip on the wood.
// The knuckles stand high and the middle joints bend sharply: a claw.
const FINGER_POSE = { base: [0.36, -0.95, -0.5], curl: [-0.05, -0.8, -0.55] };
const THUMB_POSE = { base: [0, -0.1, -0.1], curl: [-0.1, -0.7, -0.5] };
// Negative curl opens the claw, for a palm set low.
const CURL_MIN = -0.6;
const CURL_MAX = 1.6;
const curlAt = (s, steps) => CURL_MIN + (s / steps) * (CURL_MAX - CURL_MIN);
// When each finger reaches in a hook cycle: alternating, the thumb late.
const ORDER = [0, 0.5, 0.25, 0.75, 0.6];

// The forearm starts in the cuff and reaches back to the elbow on the lip.
const WRIST_Z = 0.6;
const FORE_LEN = 1.0;
const SLEEVE_R = 0.17;
// Where the elbow rests: over the desk's front lip, clear of it.
const LIP = { y: 0.42, z: 3.4 };
// The upper arm hangs from the elbow, down into the dark.
const UPPER_LEN = 2.2;

const finger = (i) => FINGERS[i];
const segR = (f, j) => f.r * (1 - j * 0.17);

function makeBuilder() {
  const out = { position: [], normal: [], color: [], uv: [], skinIndex: [], skinWeight: [], index: [] };
  return {
    // `color(p, uv)` gets the piece's own, untransformed vertex; `alpha` too.
    add(geometry, matrix, color, bone, alpha = () => 1) {
      const g = geometry.index ? geometry : geometry.toNonIndexed();
      const pos = g.attributes.position;
      const uv = g.attributes.uv;
      const p = new THREE.Vector3();
      const t = new THREE.Vector2();
      const colors = [];
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i);
        if (uv) t.fromBufferAttribute(uv, i);
        const c = typeof color === 'function' ? color(p, t) : color;
        colors.push(c.r, c.g, c.b, alpha(p, t));
      }
      g.applyMatrix4(matrix);
      const base = out.position.length / 3;
      const nor = g.attributes.normal;
      for (let i = 0; i < pos.count; i++) {
        out.position.push(pos.getX(i), pos.getY(i), pos.getZ(i));
        out.normal.push(nor.getX(i), nor.getY(i), nor.getZ(i));
        out.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
        out.skinIndex.push(bone, 0, 0, 0);
        out.skinWeight.push(1, 0, 0, 0);
      }
      out.color.push(...colors);
      if (g.index) for (let i = 0; i < g.index.count; i++) out.index.push(base + g.index.getX(i));
      else for (let i = 0; i < pos.count; i++) out.index.push(base + i);
      geometry.dispose();
    },
    finish() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(out.normal, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(out.color, 4));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(out.skinIndex, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(out.skinWeight, 4));
      g.setIndex(out.index);
      return g;
    },
  };
}

const M = () => new THREE.Matrix4();
const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
const S = (x, y, z) => new THREE.Matrix4().makeScale(x, y, z);
const mix = (a, b, k) => a.clone().lerp(b, Math.min(1, Math.max(0, k)));

// One bony finger segment from its joint (z 0) to the next (z -len): a lathe
// that bulges over the joint (the bone's head), pinches to a thin waist in
// the middle and flares again toward the next joint. On top of the joint the
// skin is pulled tight over a sharp ridge; the sides are a little flattened.
// `v` (uv.y) runs 0 at the joint to 1 at the end. The lathe's seam is
// underneath, out of sight.
function boneSegment(r0, r1, len, tip) {
  const mid = (r0 + r1) / 2;
  const pts = [];
  const knob = r0 * 1.22;
  for (let i = 0; i <= 3; i++) {
    const a = -Math.PI / 2 + (i / 3) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(1e-4, Math.cos(a) * knob), Math.sin(a) * knob));
  }
  pts.push(new THREE.Vector2(r0 * 1.04, len * 0.1));
  pts.push(new THREE.Vector2(r0 * 0.86, len * 0.26));
  pts.push(new THREE.Vector2(mid * 0.8, len * 0.48));
  pts.push(new THREE.Vector2(r1 * 0.84, len * 0.68));
  if (tip) {
    // The last pad narrows to a point under the nail.
    pts.push(new THREE.Vector2(r1 * 0.8, len * 0.84));
    for (let i = 1; i <= 4; i++) {
      const a = (i / 4) * (Math.PI / 2);
      pts.push(new THREE.Vector2(Math.max(1e-4, Math.cos(a) * r1 * 0.8), len * 0.84 + Math.sin(a) * len * 0.2));
    }
  } else {
    pts.push(new THREE.Vector2(r1 * 1.06, len * 0.9));
    for (let i = 1; i <= 3; i++) {
      const a = (i / 3) * (Math.PI / 2);
      pts.push(new THREE.Vector2(Math.max(1e-4, Math.cos(a) * r1 * 1.06), len * 0.9 + Math.sin(a) * r1 * 0.7));
    }
  }
  const g = new THREE.LatheGeometry(pts, 14, Math.PI).rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i) * 0.84;
    const z = pos.getZ(i);
    const v = -z / len;
    const rho = Math.hypot(x, y) || 1;
    const top = Math.max(0, y / rho) ** 5;
    // A sharp crest over the joint, and a lower one where the next begins.
    if (v < 0.22) y += top * r0 * 0.24 * (1 - v / 0.22);
    if (!tip && v > 0.84) y += top * r1 * 0.22 * ((v - 0.84) / 0.16);
    // The waist is a bone, not a tube: a faint flat ridge along its back.
    y += top * mid * 0.12 * Math.sin(Math.PI * Math.min(1, Math.max(0, (v - 0.2) / 0.6)));
    pos.setXYZ(i, x * (1 + 0.1 * (1 - Math.abs(v - 0.5) * 2)), y, z);
  }
  g.computeVertexNormals();
  return g;
}

// A knuckle (the head of a hand bone): a squashed sphere drawn up into a
// sharp ridge along the finger, the skin tight over it.
function knuckleGeometry(r) {
  const g = new THREE.SphereGeometry(1, 14, 10);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const up = Math.max(0, y);
    pos.setXYZ(i, x * (1 - 0.75 * up) * r * 1.15, (y + up * up * 0.6) * r * 0.62, z * r * 1.9);
  }
  g.computeVertexNormals();
  return g;
}

// The lines of the hand's bones over its back, wrist to knuckle, per finger.
const metacarpal = (f, k) => ({ x: f.at[0] * (0.45 + 0.55 * k), z: 0.3 + (f.at[2] + 0.05 - 0.3) * k });

// How far the bones push the skin up at (x, z) on the back of the hand: a
// thin sharp ridge over each, the flesh between them sunk in.
function boneRidges(x, z) {
  let h = -0.003;
  for (const f of FINGERS.slice(0, 4)) {
    const a = metacarpal(f, 0);
    const b = metacarpal(f, 1);
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const k = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    const d = Math.hypot(x - (a.x + dx * k), z - (a.z + dz * k));
    // Higher toward the knuckle, where the bone's head lifts the skin.
    h = Math.max(h, (0.008 + 0.008 * k) * Math.exp(-((d / 0.04) ** 2)));
  }
  return h;
}

// The palm: a sphere pushed into a rounded square, domed on the back and
// cupped underneath, with the bones standing out on the back. Its uv is a
// flat map from above into the middle of the skin texture (no joint folds).
function palmGeometry() {
  const g = new THREE.SphereGeometry(1, 44, 26);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const rho = Math.hypot(x, z);
    let k = 1;
    if (rho > 1e-6) {
      const cx = Math.abs(x / rho);
      const cz = Math.abs(z / rho);
      k = (cx ** PALM.p + cz ** PALM.p) ** (-1 / PALM.p);
    }
    const nx = x * k * PALM.w;
    const nz = z * k * PALM.d + PALM.z;
    let ny = y > 0 ? y * PALM.top : y * PALM.bottom;
    if (y < 0) ny += PALM.cup * (1 - rho * rho);
    else ny += boneRidges(nx, nz) * Math.min(1, y * 3);
    pos.setXYZ(i, nx, ny, nz);
    uv.setXY(i, (x + 1) / 2, 0.3 + ((z + 1) / 2) * 0.4);
  }
  g.computeVertexNormals();
  return g;
}

// The back of the hand's height at (x, z), for setting the wrist knobs on it.
function palmTop(x, z) {
  const n = (Math.abs(x / PALM.w) ** PALM.p + Math.abs((z - PALM.z) / PALM.d) ** PALM.p) ** (1 / PALM.p);
  return PALM.top * Math.sqrt(Math.max(0, 1 - n * n)) + Math.max(0, boneRidges(x, z));
}

// A ragged sleeve: an open tube along +z whose front edge is torn.
function sleeve(r0, r1, len, ragged) {
  const g = new THREE.CylinderGeometry(r1, r0, len, 16, 4, true).rotateX(Math.PI / 2).translate(0, 0, len / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (ragged && z < len * 0.3) {
      const a = Math.atan2(y, x);
      const tear = (Math.sin(a * 5 + 1.3) * 0.5 + Math.sin(a * 11 + 0.4) * 0.35 + 0.85) * ragged;
      pos.setZ(i, z + tear * (1 - z / (len * 0.3)));
    }
  }
  g.computeVertexNormals();
  return g;
}

// The skin's procedural bump map, 256 x 256, deterministic. Fingers and the
// wrist are lathes whose uv.y runs along them, so the bands at the top and
// bottom of the map fall over the joints: deep folds across each joint
// there. Everywhere: fine creases every way, grain, and dried cracks. The
// palm maps into the middle band (palmGeometry).
function skinBump() {
  const N = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, N, N);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const line = (x, y, a, l, style, width) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  };
  // Grain.
  for (let i = 0; i < 2600; i++) {
    const v = 100 + Math.floor(rnd() * 56);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rnd() * N, rnd() * N, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  // Fine creases, mostly across the fingers, some every way.
  for (let i = 0; i < 700; i++) {
    const a = rnd() < 0.6 ? (rnd() - 0.5) * 0.6 : rnd() * Math.PI;
    line(rnd() * N, rnd() * N, a, 3 + rnd() * 9, 'rgba(45,45,45,0.4)', 1);
  }
  // Folds across each joint: deep wavy grooves with a lit lip beside them.
  for (const [y0, y1] of [[2, 44], [212, 254]]) {
    for (let i = 0; i < 9; i++) {
      const y = y0 + ((y1 - y0) * (i + rnd() * 0.6)) / 9;
      const pts = [0, 0.25, 0.5, 0.75, 1].map((k) => [k * N, y + (rnd() - 0.5) * 7]);
      for (const [style, width, dy] of [['rgba(175,175,175,0.5)', 2, -1.5], ['rgba(25,25,25,0.75)', 1.6, 0.6]]) {
        ctx.strokeStyle = style;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1] + dy);
        for (let j = 1; j < pts.length; j++) ctx.lineTo(pts[j][0], pts[j][1] + dy);
        ctx.stroke();
      }
    }
  }
  // Dried cracks: jagged dark lines.
  for (let i = 0; i < 40; i++) {
    let x = rnd() * N;
    let y = rnd() * N;
    let a = rnd() * Math.PI * 2;
    ctx.strokeStyle = 'rgba(20,20,20,0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let j = 0; j < 4; j++) {
      a += (rnd() - 0.5) * 1.6;
      x += Math.cos(a) * (3 + rnd() * 6);
      y += Math.sin(a) * (3 + rnd() * 6);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

// Lit by the room's lights, then turned ashen and put in the dark: the lit
// colour is pulled toward a dead grey-brown, so the red room does not make
// it pink, and dimmed by about 40%, so the hand sits in the desk's shadow instead of
// being lit like the phone. Past the desk's front lip (z 3.0) and below its
// top, the back of the hand, the wrist and the sleeve fall off into black,
// so the hand reads as coming up from below. The only bright parts are a
// hard warm rim where the skin turns toward the lamp: the knuckle tops (pale
// vertex colours mark them as ridges) and the finger edges. That rim is
// worked out here from the lamp's place, not with a light of its own, so the
// hand costs two draw calls (transparent DoubleSide → 2 WebGL passes) and casts no shadow. Creases sink darker.
// The contact shadow (vertex alpha below 1) gets none of it.
function skinMaterial(bump) {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, transparent: true, side: THREE.DoubleSide, roughness: 0.86, metalness: 0,
    emissive: 0x030202, bumpMap: bump, bumpScale: 4,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHandLamp = { value: LAMP };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHandWorld;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvHandWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHandWorld;\nuniform vec3 uHandLamp;')
      .replace(
        '#include <roughnessmap_fragment>',
        [
          '#include <roughnessmap_fragment>',
          'float skinK = step(0.99, vColor.a);',
          'float ridgeK = smoothstep(0.28, 0.4, vColor.g) * skinK;',
          'float creaseK = smoothstep(0.008, 0.02, vColor.g) * (1.0 - smoothstep(0.06, 0.14, vColor.g)) * skinK;',
          'roughnessFactor = mix(roughnessFactor, 0.4, ridgeK);',
        ].join('\n'),
      )
      .replace(
        '#include <opaque_fragment>',
        [
          'float lumK = dot(outgoingLight, vec3(0.3, 0.55, 0.15));',
          // Ashen, not pink: the lamp's red is pulled toward a dead grey-brown,
          // but its warmth stays, as in the reference still.
          'outgoingLight = mix(outgoingLight, lumK * vec3(1.1, 0.93, 0.76), 0.5 * skinK);',
          // In the desk's shadow: well below the lit phone.
          'outgoingLight *= mix(1.0, 0.62, skinK);',
          // Over the lip and below the top: off into the dark.
          'float lipK = max(smoothstep(2.9, 3.6, vHandWorld.z), smoothstep(0.1, -0.35, vHandWorld.y)) * skinK;',
          'outgoingLight *= 1.0 - 0.92 * lipK;',
          // The hard warm rim: skin turned toward the lamp, on the silhouette
          // edges (unbumped normal, so it stays a clean line) and on the knuckle
          // ridges facing up at it (bumped, so the wrinkles break it up).
          'vec3 lampDir = normalize((viewMatrix * vec4(uHandLamp, 1.0)).xyz + vViewPosition);',
          'float facing = dot(nonPerturbedNormal, lampDir);',
          'float edgeK = 1.0 - saturate(abs(dot(nonPerturbedNormal, normalize(vViewPosition))));',
          'float rimHard = smoothstep(0.8, 0.88, edgeK) * smoothstep(0.05, 0.18, facing);',
          'float topHard = smoothstep(0.66, 0.78, dot(normal, lampDir)) * ridgeK;',
          'outgoingLight += vec3(1.0, 0.56, 0.24) * (0.6 * rimHard + 0.8 * topHard) * (1.0 - lipK) * skinK;',
          // Creases sink toward black, so the knots and folds read.
          'outgoingLight *= 1.0 - 0.45 * creaseK * skinK;',
          '#include <opaque_fragment>',
        ].join('\n'),
      );
  };
  material.customProgramCacheKey = () => 'crawling-hand-skin';
  return material;
}

// The hand's skinned mesh. Bones: 0 root (the palm), then three per finger
// (thumb last), the forearm, the upper arm and the shadow's.
export function buildHand() {
  const root = new THREE.Bone();
  const bones = [root];
  const build = makeBuilder();
  const place = (bone) => {
    root.updateMatrixWorld(true);
    return bone.matrixWorld.clone();
  };

  // Bones first, at rest (fingers straight, the arm along +z), so every piece
  // can be built where its bone is.
  const chains = FINGERS.map((f) => {
    const chain = [];
    let parent = root;
    f.len.forEach((len, j) => {
      const bone = new THREE.Bone();
      if (j === 0) {
        bone.position.set(...f.at);
        bone.rotation.y = f.yaw;
      } else {
        // A slight sideways kink at each joint (poseHand only turns x).
        bone.position.set(0, 0, -f.len[j - 1]);
        bone.rotation.y = f.bend[j - 1];
      }
      parent.add(bone);
      bones.push(bone);
      chain.push(bone);
      parent = bone;
    });
    return chain;
  });
  const fore = new THREE.Bone();
  fore.position.set(0, 0, WRIST_Z);
  root.add(fore);
  bones.push(fore);
  const upper = new THREE.Bone();
  upper.position.set(0, 0, WRIST_Z + FORE_LEN);
  root.add(upper);
  bones.push(upper);
  const shadow = new THREE.Bone();
  root.add(shadow);
  bones.push(shadow);
  const index = (bone) => bones.indexOf(bone);

  // The contact shadow first, so it is drawn under everything else.
  const disc = new THREE.RingGeometry(0.001, 1, 24, 4).rotateX(-Math.PI / 2);
  build.add(disc, place(shadow).multiply(S(0.42, 1, 0.5)), DARK, index(shadow), (p) => 0.55 * Math.max(0, 1 - Math.hypot(p.x, p.z)) ** 1.6);

  // Palm and back of the hand.
  // Pale where the bones lift the skin, dark between them.
  const palmColor = (p) => {
    if (p.y < 0) return mottle(mix(SKIN, CREASE, 0.45), p);
    const ridge = boneRidges(p.x, p.z);
    const c = ridge > 0.006 ? mix(SKIN, STRETCHED, (ridge - 0.006) * 60) : mix(SKIN, CREASE, -ridge * 60 * Math.min(1, p.y * 20));
    return mottle(c, p, ridge > 0.01 ? 0.4 : 1);
  };
  build.add(palmGeometry(), M(), palmColor, 0);
  // The fleshless pad under the thumb, joining it to the palm.
  build.add(new THREE.SphereGeometry(1, 12, 8), T(-0.2, -0.015, 0.02).multiply(S(0.09, 0.06, 0.15)), SKIN, 0);
  // Two knobs of the wrist's small bones, above the wrist.
  for (const x of [-0.08, 0.07]) build.add(new THREE.SphereGeometry(1, 10, 6), T(x, palmTop(x, 0.27) - 0.012, 0.27).multiply(S(0.05, 0.022, 0.04)), STRETCHED, 0);
  FINGERS.slice(0, 4).forEach((f) => {
    // A gnarled knuckle. No tendon strings: drawn as tubes they read as a
    // glove's seams from the room camera; the soft bone ridges carry them.
    build.add(knuckleGeometry(f.r), T(f.at[0], f.at[1] + 0.018, f.at[2] + 0.03).multiply(new THREE.Matrix4().makeRotationY(f.yaw)), (p) => mottle(mix(STRETCHED, SKIN, -p.y * 20), p, 0.6), 0);
  });

  // Fingers and thumb.
  chains.forEach((chain, fi) => {
    const f = finger(fi);
    chain.forEach((bone, j) => {
      const len = f.len[j];
      const r0 = segR(f, j);
      const r1 = segR(f, j + 1);
      const tip = j === SEGMENTS - 1;
      // Pale on the crest over each joint, dark in the folds under it and
      // along the thin waist's sides.
      const color = (p, uv) => {
        const v = uv.y;
        const rho = Math.hypot(p.x, p.y) || 1;
        const top = Math.max(0, p.y / rho);
        const joint = Math.max(0, 1 - v / 0.28, (v - 0.75) / 0.25);
        let c = mix(SKIN, STRETCHED, joint * top ** 2 * 1.4);
        c.lerp(CREASE, Math.min(1, joint * Math.max(0, -p.y / rho) * 0.6 + (1 - joint) * (1 - top) * 0.35));
        if (tip) c = mix(c, TIP, v * 0.8);
        return mottle(c, p, 0.8);
      };
      build.add(boneSegment(r0, r1, len, tip), place(bone), color, index(bone));
      if (tip) {
        // The nail: dark, cracked, curving down just past the tip.
        const nail = new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
        const at = place(bone).multiply(T(0, r1 * 0.5, -len * 0.9)).multiply(new THREE.Matrix4().makeRotationX(-0.42)).multiply(S(r1 * 0.85, r1 * 0.3, len * 0.46));
        const cracked = (p) => {
          const c = mix(NAIL, NAIL_TIP, 0.5 - p.z * 0.7);
          const crack = Math.abs(Math.sin(p.x * 7 + p.z * 3 + fi)) < 0.18 || p.z < -0.85;
          return crack ? c.lerp(DARK, 0.85) : c;
        };
        build.add(nail, at, cracked, index(bone));
      }
    });
  });

  // The thin wrist (with the bump of the ulna), into the ragged cuff.
  const wrist = new THREE.LatheGeometry([
    [0.0001, -0.02], [0.2, 0.0], [0.17, 0.12], [0.13, 0.26], [0.125, 0.4], [0.13, 0.48],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 16).rotateX(Math.PI / 2).scale(1, 0.6, 1);
  build.add(wrist, T(0, 0.0, 0.18), (p) => mottle(mix(SKIN, CREASE, (p.z - 0.15) * 1.5), p), 0);
  build.add(new THREE.SphereGeometry(0.045, 8, 6), T(0.105, 0.03, 0.47), STRETCHED, 0);
  build.add(sleeve(0.2, 0.215, 0.32, 0.08), T(0, 0.0, 0.5).multiply(S(1, 0.78, 1)), (p) => mix(CLOTH, DARK, p.z / 0.4), 0);

  // The sleeved forearm (stretched to reach the lip) and the upper arm.
  build.add(sleeve(SLEEVE_R, SLEEVE_R * 1.08, FORE_LEN, 0), place(fore).multiply(S(1, 0.85, 1)), (p) => mix(CLOTH.clone().multiplyScalar(0.7), DARK, p.z / FORE_LEN * 1.4), index(fore));
  build.add(new THREE.SphereGeometry(SLEEVE_R * 1.1, 12, 8), place(upper), DARK, index(upper));
  build.add(new THREE.CylinderGeometry(SLEEVE_R * 1.1, SLEEVE_R * 1.15, UPPER_LEN, 12, 1, true).translate(0, -UPPER_LEN / 2, 0), place(upper), DARK, index(upper));

  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  const bump = skinBump();
  bump.repeat.set(1, 1);
  const material = skinMaterial(bump);
  const mesh = new THREE.SkinnedMesh(build.finish(), material);
  mesh.add(root);
  mesh.bind(skeleton);
  mesh.scale.setScalar(HAND_SCALE);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  // The bones move it far from its bind box: never cull it by that box.
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return { mesh, bones, skeleton, material, bump, chains, fore, upper, shadow };
}

const tmp = {
  v: new THREE.Vector3(), w: new THREE.Vector3(), e: new THREE.Vector3(), q: new THREE.Quaternion(),
  qr: new THREE.Quaternion(), z: new THREE.Vector3(0, 0, 1), up: new THREE.Euler(),
};

// The tip of a finger in world space.
function tipOf(chain, f, out) {
  chain[0].updateMatrixWorld(true);
  return out.set(0, 0, -f.len[SEGMENTS - 1]).applyMatrix4(chain[SEGMENTS - 1].matrixWorld);
}

function setFinger(chain, pose, curl, extra) {
  for (let j = 0; j < SEGMENTS; j++) chain[j].rotation.x = pose.base[j] + pose.curl[j] * curl + (j === 0 ? extra : 0);
}

// Hooks one finger onto the wood: the smallest curl that brings its tip down
// to `target` (world y). A tip still off the desk keeps a gripping curl.
function hook(chain, f, target, extra) {
  const pose = f.thumb ? THUMB_POSE : FINGER_POSE;
  const steps = 22;
  let prevY = null;
  let best = { y: Infinity, c: 0 };
  for (let s = 0; s <= steps; s++) {
    const c = curlAt(s, steps);
    setFinger(chain, pose, c, extra);
    const tip = tipOf(chain, f, tmp.v);
    if (s === 0 && tip.z > 2.85) {
      setFinger(chain, pose, f.thumb ? 0 : 0.4, extra);
      return;
    }
    // Curling round the lip's edge would bury the tip in it: stop a step short.
    if (s > 0 && tip.z > 2.9 && tip.y < 0.05) {
      setFinger(chain, pose, curlAt(s - 1, steps), extra);
      return;
    }
    if (tip.y <= target) {
      if (prevY !== null && prevY !== tip.y) {
        const k = (prevY - target) / (prevY - tip.y);
        setFinger(chain, pose, curlAt(s - 1 + k, steps), extra);
      }
      return;
    }
    if (tip.y < best.y) best = { y: tip.y, c };
    prevY = tip.y;
  }
  // Out of reach (the palm lifted): the lowest the tip can go.
  setFinger(chain, pose, best.c, extra);
}

// Poses the whole hand for one frame of the effect.
export function poseHand(hand, pose) {
  const { mesh, chains, fore, upper, shadow, skeleton } = hand;
  mesh.position.set(pose.x, pose.y, pose.z);
  mesh.rotation.set(pose.pitch, pose.yaw, 0, 'YXZ');
  mesh.updateMatrixWorld(true);

  FINGERS.forEach((f, fi) => {
    const u = (((pose.gait - ORDER[fi]) % 1) + 1) % 1;
    const reach = (u < 0.35 ? Math.sin(Math.PI * (u / 0.35)) : 0) * pose.walking;
    const flick = fi === 0 && pose.twitch ? Math.max(0, Math.sin(pose.twitch * 6 + 1)) ** 10 : 0;
    const target = segR(f, SEGMENTS) * 1.5 * HAND_SCALE + 0.06 + 0.06 * reach + 0.1 * flick;
    hook(chains[fi], f, target, 0.3 * reach + 0.5 * flick);
  });

  // The forearm reaches back from the wrist to the elbow on the desk's lip;
  // below the lip (climbing) it hangs down instead.
  const wrist = tmp.w.set(0, 0, WRIST_Z).applyMatrix4(mesh.matrixWorld);
  const back = { x: Math.sin(pose.yaw), z: Math.cos(pose.yaw) };
  const t = Math.max(0, (LIP.z - wrist.z) / Math.max(0.2, back.z));
  const lip = new THREE.Vector3(wrist.x + back.x * t, LIP.y, LIP.z);
  const hang = new THREE.Vector3(wrist.x, wrist.y - 0.7, Math.max(LIP.z, wrist.z + 0.15));
  const k = Math.min(1, Math.max(0, (wrist.z - 2.95) / 0.3));
  const elbow = tmp.e.copy(lip).lerp(hang, k);
  const root = hand.bones[0];
  const local = root.worldToLocal(elbow.clone());
  const dir = local.clone().sub(fore.position);
  const length = Math.max(0.12, dir.length());
  fore.quaternion.setFromUnitVectors(tmp.z, dir.normalize());
  fore.scale.set(1, 1, length / FORE_LEN);
  // The upper arm hangs straight down from the elbow, turned with the hand.
  upper.position.copy(local);
  mesh.getWorldQuaternion(tmp.qr).invert();
  upper.quaternion.copy(tmp.qr).multiply(tmp.q.setFromEuler(tmp.up.set(0, pose.yaw, 0)));

  // The shadow lies on the desk under the palm, while the palm is over it.
  const palm = new THREE.Vector3(pose.x, 0.006, pose.z - 0.05);
  shadow.position.copy(root.worldToLocal(palm));
  shadow.quaternion.copy(upper.quaternion);
  const over = Math.min(1, Math.max(0, (2.85 - pose.z + 0.5) / 0.5)) * (pose.y > 0 ? 1 : 0);
  shadow.scale.setScalar(Math.max(1e-4, over * (1 + Math.max(0, pose.y - 0.3))));

  hand.material.opacity = pose.opacity;
  mesh.updateMatrixWorld(true);
  skeleton.update();
}

export function bindCrawlingHand(room) {
  let hand = null;
  const END = PATH.at(-1);

  // Park the mesh below the desk, invisible. Does NOT dispose anything.
  // rest() is an alias for hide(); the scheduler calls it at the end of each
  // visit and after each play, so the mesh stays in the room across visits and
  // the compiled shader is never released between plays.
  function hide() {
    if (!hand) return;
    hand.mesh.visible = false;
    hand.mesh.position.set(PATH[0].x, SUNK_Y - 1, PATH[0].z);
  }

  // Full disposal. Only called on a real page teardown or in tests that need
  // to verify resource cleanup. The room never tears down in normal use, so
  // the mesh stays resident until the page closes.
  function teardown() {
    if (!hand) return;
    room.remove(hand.mesh);
    hand.mesh.geometry.dispose();
    hand.material.dispose();
    hand.bump.dispose();
    hand.skeleton.dispose();
    hand = null;
  }

  // Build the mesh now and add it invisible so renderer.compileAsync
  // can compile the custom skin shader before the hand ever appears.
  // compileAsync visits every mesh in the scene, visible or not, so keeping it
  // invisible costs no draw call at rest. Called once at setup (setup.js calls
  // warmHand() after beginVisit; main.js then calls warmUp()).
  function warmup() {
    if (hand) return;
    hand = buildHand();
    hand.mesh.position.set(PATH[0].x, SUNK_Y - 1, PATH[0].z);
    hand.mesh.visible = false;
    room.add(hand.mesh);
  }

  return {
    // Where it stops, the part the player must see: the palm and fingers at
    // the end of the walk. (The climb starts below the frame.)
    anchor: { center: new THREE.Vector3(END.x, 0.25, END.z - 0.45), radius: 0.35 },
    warmup,
    teardown,
    apply(pose) {
      // Poses below or at SUNK_Y are the hidden start and end of the walk.
      // Hide and keep — do not dispose — so the same mesh and compiled shader
      // are reused on the next play without rebuilding.
      if (pose.y <= SUNK_Y + 0.02) return hide();
      if (!hand) warmup(); // first apply without prior warmup builds the mesh
      hand.mesh.visible = true;
      poseHand(hand, pose);
    },
    rest: hide, // hide only, keep the mesh and its compiled shader alive
  };
}
