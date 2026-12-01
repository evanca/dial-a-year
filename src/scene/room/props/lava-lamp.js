import * as THREE from 'three';
import { paint } from '../../textures/canvas.js';

// Lava lamp: a glossy
// black cone cap, a tall bullet of glass glowing hot magenta and a squat
// black base. The magenta is the only one in the room.
//
// The wax is not geometry: the glass's own shader paints it (lava-drift.js),
// facing the camera, so the calm blobs, the wavy column and the haunt's face
// cost no draw call of their own.

// The glass, bottom to top in the lamp's space: it stands on the base and
// is `GLASS.height` tall. `profile` is [height 0…1, radius] (the hero shot's
// outline: widest just under the middle, narrow under the cap).
export const GLASS = Object.freeze({
  bottom: 0.28,
  height: 1.39,
  profile: Object.freeze([[0, 0.25], [0.2, 0.275], [0.45, 0.282], [0.7, 0.245], [0.88, 0.2], [1, 0.17]]),
});

// How strong the glow around the lamp is at rest (×0xeb38d3, additive).
const HALO = 0.55;

export function buildLavaLamp() {
  const group = new THREE.Group();
  const black = new THREE.MeshStandardMaterial({ color: 0x0b090e, metalness: 0.35, roughness: 0.3, envMapIntensity: 0.4 });
  const foot = [[0.33, 0], [0.345, 0.04], [0.335, 0.12], [0.3, 0.21], [0.265, 0.265], [0.25, GLASS.bottom], [0, GLASS.bottom]];
  group.add(new THREE.Mesh(lathe(foot), black));
  const cap = new THREE.Mesh(lathe([[0.18, 0], [0.175, 0.03], [0.12, 0.25], [0.085, 0.29], [0, 0.29]]), black);
  cap.position.y = GLASS.bottom + GLASS.height - 0.01;
  group.add(cap);

  // Emissive white: the shader writes the colour; the glow channel scales
  // emissiveIntensity, so dimming and lights-out reach the wax too.
  const glass = new THREE.MeshStandardMaterial({
    color: 0x160612,
    emissive: 0xffffff,
    emissiveIntensity: 1,
    roughness: 0.12,
    metalness: 0,
    // The room's reflection would wash the dark liquid pale.
    envMapIntensity: 0.08,
    // Only for its outline: the shader fades the last pixel or two of the
    // silhouette, a smooth edge with no anti-aliased render target.
    transparent: true,
  });
  // Found by name for the lava face (src/haunts/).
  glass.name = 'lava-glass';
  const column = new THREE.Mesh(lathe(GLASS.profile.map(([h, r]) => [r, h * GLASS.height])), glass);
  column.position.y = GLASS.bottom;
  group.add(column);
  // A thin black collar where the glass meets the base.
  const ring = GLASS.profile[0][1] + 0.012;
  const collar = new THREE.Mesh(lathe([[ring, 0], [ring, 0.035], [0, 0.035]]), black);
  collar.position.y = GLASS.bottom - 0.01;
  group.add(collar);

  // The soft glow around the lamp, on the wall side of the glass: one
  // additive plane, kept out of the merge (`live`) so it casts no shadow.
  // It follows the same glow channel, so dimming and lights-out reach it.
  const haloMaterial = new THREE.MeshBasicMaterial({
    map: haloTexture(),
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  // The glow sync (lights.js) sets `emissiveIntensity`; on this unlit
  // material it scales the colour.
  const haloColor = new THREE.Color(0xeb38d3);
  let haloLevel = HALO;
  Object.defineProperty(haloMaterial, 'emissiveIntensity', {
    get: () => haloLevel,
    set: (v) => haloMaterial.color.copy(haloColor).multiplyScalar((haloLevel = v)),
  });
  haloMaterial.emissiveIntensity = HALO;
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.4), haloMaterial);
  halo.position.set(0, GLASS.bottom + GLASS.height * 0.42, -0.45);
  halo.userData.live = true;
  group.add(halo);

  group.userData.glow = [
    { material: glass, base: glass.emissiveIntensity, light: 'lava' },
    { material: haloMaterial, base: HALO, light: 'lava' },
  ];
  group.userData.light = { y: 1.2, color: 0xeb38d3 };
  return group;
}

// An oval glow, brightest round the glass, gone before the plane's edge.
function haloTexture() {
  return paint(128, 192, (ctx, w, h) => {
    ctx.translate(w / 2, h / 2);
    ctx.scale(1, h / w);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.15)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-w / 2, -w / 2, w, w);
  });
}

function lathe(points) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 32);
}
