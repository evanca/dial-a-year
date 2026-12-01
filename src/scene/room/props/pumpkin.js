import * as THREE from 'three';
import { paint } from '../../textures/canvas.js';
import { FACE_TEX, FACE_GLOW } from './pumpkin-face-layout.js';

// Jack-o'-lantern: a ribbed pumpkin whose carved face glows from inside.
// The face is an emissive map, so the glow costs no extra geometry.
let faceMap = null;
export function buildPumpkin(radius = 0.6) {
  faceMap ??= faceTexture();
  const group = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({
    color: 0xd9530f,
    roughness: 0.55,
    emissive: 0xffa040,
    emissiveMap: faceMap,
    emissiveIntensity: 7,
  });
  const body = new THREE.Mesh(ribbedGeometry(radius), skin);
  // The face is drawn at the back of the texture; turn it to the front.
  body.rotation.y = Math.PI;
  group.add(body);
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.08, radius * 0.12, radius * 0.35, 6),
    new THREE.MeshStandardMaterial({ color: 0x4a3a18, roughness: 0.9 }),
  );
  stem.position.y = radius * 0.85;
  stem.rotation.z = 0.25;
  group.add(stem);
  // `light`: its own lights-out channel (src/reactions/phone.js).
  group.userData.glow = [{ material: skin, base: skin.emissiveIntensity, light: 'pumpkins' }];
  return group;
}

function ribbedGeometry(r) {
  const profile = [];
  for (let i = 0; i <= 16; i++) {
    const a = -Math.PI / 2 + (i / 16) * Math.PI;
    profile.push(new THREE.Vector2(Math.max(0.001, Math.cos(a) * r), Math.sin(a) * r * 0.78));
  }
  const geometry = new THREE.LatheGeometry(profile, 48);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const k = 1 + 0.06 * Math.cos(10 * Math.atan2(z, x));
    pos.setX(i, x * k);
    pos.setZ(i, z * k);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// The same face grinning wider, for the room item reaction: swapped
// in as the emissive map, so it costs one texture and no recompile.
let grinMap = null;
export function wideGrinTexture() {
  grinMap ??= faceTexture({ grin: 1.45, eyes: 1.6 });
  return grinMap;
}

// The face texture dimensions and glow gradient, exported so
// src/scene/haunts/bind-pumpkin.js can reference them without duplicating
// the numbers (a test pins them).
export { FACE_TEX, FACE_GLOW } from './pumpkin-face-layout.js';

// Black everywhere except the carved eyes, nose and grin (centred at u = 0.5).
// `grin` widens and deepens the mouth; `eyes` slants the eyes into a leer.
function faceTexture({ grin = 1, eyes = 1 } = {}) {
  return paint(FACE_TEX.w, FACE_TEX.h, (ctx, w, h) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    const g = ctx.createRadialGradient(FACE_GLOW.x, FACE_GLOW.y, FACE_GLOW.inner, FACE_GLOW.x, FACE_GLOW.y, FACE_GLOW.outer * grin);
    g.addColorStop(0, '#fff2c0');
    g.addColorStop(1, '#ff9a30');
    ctx.fillStyle = g;
    const cx = w / 2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + side * 18, h * 0.42);
      ctx.lineTo(cx + side * 34, h * (0.42 - 0.14 * eyes));
      ctx.lineTo(cx + side * 50, h * 0.42);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(cx - 7, h * 0.52);
    ctx.lineTo(cx, h * 0.45);
    ctx.lineTo(cx + 7, h * 0.52);
    ctx.fill();
    // The corners rise as the grin widens.
    const corner = 56 * grin;
    const cornerY = h * (0.58 - 0.06 * (grin - 1));
    const lip = h * Math.min(0.97, 0.86 + 0.1 * (grin - 1));
    ctx.beginPath();
    ctx.moveTo(cx - corner, cornerY);
    const teeth = [[-40, 0.7], [-28, 0.64], [-14, 0.72], [0, 0.65], [14, 0.72], [28, 0.64], [40, 0.7]];
    ctx.quadraticCurveTo(cx, h * 0.68, cx + corner, cornerY);
    ctx.quadraticCurveTo(cx + 30 * grin, lip, cx, lip - h * 0.02);
    ctx.quadraticCurveTo(cx - 30 * grin, lip, cx - corner, cornerY);
    ctx.fill();
    ctx.fillStyle = '#000';
    for (const [x, y] of teeth.filter((_, i) => i % 2)) ctx.fillRect(cx + x * grin - 5, h * y, 10, 12);
  });
}
