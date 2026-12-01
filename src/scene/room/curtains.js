import * as THREE from 'three';
import { curtainTexture } from '../textures/fabric.js';
import { WINDOW } from './window.js';

const WIDTH = 1.3;

// Two printed curtains framing the window, gathered by a rope tie-back.
// Folds are a sine ripple whose depth grows toward the hem; above the tie
// the cloth hangs straight, below it pinches in and flares out.
export function buildCurtains(m, wallZ) {
  const map = curtainTexture();
  map.repeat.set(1.4, 2.2);
  const cloth = new THREE.MeshStandardMaterial({ map, roughness: 0.95, side: THREE.DoubleSide });
  const twitch = twitchCloth(cloth);
  const rope = new THREE.MeshStandardMaterial({ color: 0xb08a58, roughness: 0.8 });
  const group = new THREE.Group();
  const top = WINDOW.top + 0.7;
  const bottom = WINDOW.bottom - 1.1;
  for (const side of [-1, 1]) {
    const edge = side < 0 ? WINDOW.left - 0.15 : WINDOW.right + 0.15;
    const panel = new THREE.Mesh(curtainGeometry(WIDTH, top - bottom, side), cloth);
    panel.position.set(edge, (top + bottom) / 2, wallZ + 0.62);
    group.add(panel);
    const tieY = bottom + (top - bottom) * 0.38;
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.05, 8, 20), rope);
    tie.scale.set(1, 0.5, 1.2);
    tie.rotation.x = Math.PI / 2;
    tie.position.set(edge + side * WIDTH * 0.72, tieY, wallZ + 0.72);
    group.add(tie);
  }
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, WINDOW.right - WINDOW.left + 3, 10), m.brass);
  rod.rotation.z = Math.PI / 2;
  rod.position.set((WINDOW.left + WINDOW.right) / 2, top + 0.05, wallZ + 0.62);
  group.add(rod);
  group.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true;
  });
  group.userData.twitch = twitch;
  return group;
}

// The room item reaction: something brushes the right curtain from
// behind. The curtains merge into the backdrop mesh, so the bulge is a
// vertex offset in the cloth's shader, driven by one uniform (`value`,
// -1 … 1, 0 at rest): no extra draw call, no recompile while it plays.
// Room space: the right panel is the cloth right of the window's middle;
// the bulge is deepest at its window edge, at sill-to-tie height.
function twitchCloth(cloth) {
  const twitch = { value: 0 };
  const middle = (WINDOW.left + WINDOW.right) / 2;
  const inner = WINDOW.right - 0.2;
  const outer = WINDOW.right + 1.45;
  cloth.onBeforeCompile = (shader) => {
    shader.uniforms.uTwitch = twitch;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTwitch;')
      .replace('#include <begin_vertex>', /* glsl */ `
        #include <begin_vertex>
        if (uTwitch != 0.0 && position.x > ${f(middle)}) {
          float edge = clamp((${f(outer)} - position.x) / ${f(outer - inner)}, 0.0, 1.0);
          float height = exp(-pow(position.y - ${f(WINDOW.bottom + 1.5)}, 2.0) / 2.5);
          float push = uTwitch * edge * edge * height;
          transformed.z += 0.24 * push;
          transformed.x += 0.07 * push;
        }`);
  };
  cloth.customProgramCacheKey = () => 'curtain-twitch';
  return twitch;
}

const f = (n) => Number(n).toFixed(4);

// `side` -1 hangs left of the window and gathers toward the left wall.
function curtainGeometry(width, height, side) {
  const geometry = new THREE.PlaneGeometry(width, height, 28, 24);
  const pos = geometry.attributes.position;
  const tie = -height / 2 + height * 0.38;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / width + 0.5; // 0 … 1 across
    const y = pos.getY(i);
    // Distance from the window edge: 0 at the window, 1 at the outer edge.
    const out = side < 0 ? 1 - u : u;
    // Gather: near the tie the cloth pulls toward the outer edge.
    const pinch = Math.exp(-Math.pow((y - tie) / (height * 0.22), 2));
    const gathered = out + (1 - out) * pinch * 0.62;
    // Above and below the tie the inner edge spills a little over the glass.
    const x = side * (gathered * width - 0.35 * (1 - pinch));
    const folds = Math.sin(u * Math.PI * 9) * (0.06 + 0.1 * (1 - pinch));
    pos.setXYZ(i, x, y, folds + 0.12 * pinch);
  }
  geometry.computeVertexNormals();
  return geometry;
}
