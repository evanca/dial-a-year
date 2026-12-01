import * as THREE from 'three';
import { corkTexture } from '../textures/room.js';
import { noteTexture } from '../textures/paper.js';
import { NOTE_START } from '../../reactions/note-fall.js';
import { mergeStatic } from '../geometry.js';

// The note's pinned pose comes from the fall path, so the two never disagree.
export const NOTE_POSITION = new THREE.Vector3(NOTE_START.x, NOTE_START.y, NOTE_START.z);

// Board size and place. Left of the old spot so the whole note stays in
// frame on a 360 px wide phone.
export const BOARD = { cx: 2.2, cy: 4.4, w: 4.4, h: 3.2 };

// Large honey-framed corkboard with one note and a few pins whose papers
// are gone.
export function buildCorkboard(m, wallFront) {
  const group = new THREE.Group();
  const { cx, cy, w, h } = BOARD;

  const map = corkTexture();
  map.repeat.set(2, 1.4);
  const cork = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, 0.08),
    new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.5, roughness: 1 }),
  );
  cork.position.set(cx, cy, wallFront + 0.04);
  group.add(cork);

  // The frame and the pins never move: the bars merge into one mesh and the
  // pins draw as two instanced meshes: 3 draw calls instead of 18 (the low
  // tier's render budget).
  const t = 0.16;
  const frame = new THREE.Group();
  for (const [bw, bh, x, y] of [
    [w + t * 2, t, cx, cy + h / 2 + t / 2],
    [w + t * 2, t, cx, cy - h / 2 - t / 2],
    [t, h, cx - w / 2 - t / 2, cy],
    [t, h, cx + w / 2 + t / 2, cy],
  ]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.14), m.honeyWood);
    bar.position.set(x, y, wallFront + 0.07);
    frame.add(bar);
  }
  group.add(mergeStatic(frame, { castShadow: false }));

  const noteZ = NOTE_POSITION.z;
  const note = new THREE.Mesh(
    curledPaper(1.15, 0.86),
    new THREE.MeshStandardMaterial({ map: noteTexture(), roughness: 0.85, side: THREE.DoubleSide }),
  );
  note.position.copy(NOTE_POSITION);
  note.rotation.z = NOTE_START.rz;
  note.userData.bleed = bleedInk(note.material);
  group.add(note);
  group.userData.note = note;

  const pins = [[NOTE_POSITION.x - 0.02, NOTE_POSITION.y + 0.36, noteZ + 0.01, 0x7a1410]];
  for (const [x, y] of [[0.5, 5.5], [3.4, 5.4], [3.9, 3.3], [2.8, 3.1], [0.8, 3.3]]) {
    pins.push([x, y, wallFront + 0.08, [0xd8a23a, 0x3b5fa0, 0x2e6b3a][Math.floor(x * 7) % 3]]);
  }
  group.add(...buildPins(m, pins));

  // Only the note casts a shadow (it falls across the desk); the flat board
  // would cost shadow draws for nothing.
  group.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true;
  });
  note.castShadow = true;
  return group;
}

// The room item reaction: the note's red ink runs down the paper.
// Each texel takes the darkest ink a little above it (and a hair to each
// side), fading with distance, so the letters and drips lengthen and
// feather. One uniform (`value`, 0 … 1); at 0 the shader skips it.
function bleedInk(material) {
  const bleed = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBleed = bleed;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uBleed;')
      .replace('#include <map_fragment>', /* glsl */ `
        #include <map_fragment>
        #ifdef USE_MAP
          if (uBleed > 0.001) {
            vec3 paper = sampledDiffuseColor.rgb;
            vec3 ink = paper;
            for (int i = 1; i <= 6; i++) {
              float k = float(i) / 6.0;
              float wobble = sin(vMapUv.x * 140.0 + float(i) * 1.7);
              vec2 above = vec2(0.004 * wobble, 0.11 * k) * uBleed;
              vec3 drip = texture2D(map, vMapUv + above).rgb;
              vec3 side = texture2D(map, vMapUv + vec2((k - 0.5) * 0.02 * uBleed, 0.01 * uBleed)).rgb;
              ink = min(ink, mix(min(drip, side), paper, k * 0.5));
            }
            diffuseColor.rgb *= ink / max(paper, vec3(0.02));
          }
        #endif`);
  };
  material.customProgramCacheKey = () => 'note-bleed';
  return bleed;
}

// Paper that lifts away from the board at the bottom corners.
function curledPaper(w, h) {
  const geometry = new THREE.PlaneGeometry(w, h, 16, 12);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / (w / 2);
    // Clamp: float error at the top edge can dip below 0, and pow() of a
    // negative base is NaN, which the bloom blur smears across the frame.
    const y = Math.max(0, (h / 2 - pos.getY(i)) / h);
    pos.setZ(i, Math.pow(y, 2.2) * 0.12 * (0.4 + Math.abs(x)));
  }
  geometry.computeVertexNormals();
  return geometry;
}

// Push pins at [x, y, z, colour]: every head in one instanced mesh (a white
// material times each pin's own colour) and every steel shaft in another.
function buildPins(m, pins) {
  const heads = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.05, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }),
    pins.length,
  );
  const shafts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 6), m.metal, pins.length);
  const at = new THREE.Matrix4();
  const tilt = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  const color = new THREE.Color();
  pins.forEach(([x, y, z, hex], i) => {
    heads.setMatrixAt(i, at.makeTranslation(x, y, z + 0.06));
    heads.setColorAt(i, color.setHex(hex));
    shafts.setMatrixAt(i, at.makeTranslation(x, y, z + 0.02).multiply(tilt));
  });
  for (const mesh of [heads, shafts]) mesh.computeBoundingSphere();
  return [heads, shafts];
}
