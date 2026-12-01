import * as THREE from 'three';
import { paint } from '../textures/canvas.js';
import { tvMask } from './art-photo.js';
import { PRESSED } from '../../haunts/effects/tv-silhouette.js';

// Scene binding for the creature in the TV. See bind-desk.js
// for the contract.
//
// The creature lives in the screen's own shader: inside it, everything the
// glass sends out dips, the static and any highlight on the glossy glass
// alike, so no light in the room washes it out. Uniforms only: no extra
// draw call, no added glow, and the static keeps running behind it.
//
// Art (owner-supplied): the creature cut out of the owner's reference
// art into one gray atlas,
// app/main/room/tv-creature.webp: three tiles of the whole
// glass, body, head and hand, each how much the static darkens there. The
// reference's own rim light and grain stay in it. It loads when the room
// binds; its texture is made (through paint(), so a weak tier gets fewer
// texels) when the creature first shows and freed at rest. Until the image
// is in, or if it fails, the cheap painted head-and-shoulders mask stands in.
export const CREATURE_URL = new URL('../../../app/main/room/tv-creature.webp', import.meta.url).href;
const ATLAS = Object.freeze({ width: 1200, height: 320 });

function loadImage(url) {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

// Screen UV (0–1, v up). Pivots: the body turns about its base, the head
// about the neck, the hand spreads from the palm.
const GLSL = /* glsl */ `
uniform sampler2D hauntMask;
uniform sampler2D hauntAtlas;
uniform float hauntStrength;
uniform float hauntArt;
uniform vec3 hauntBody;  // x shift, y shift, turn (rad)
uniform vec2 hauntHead;  // turn (rad), x shift
uniform vec3 hauntHand;  // scale, slide, opacity
uniform vec4 hauntFx;    // burst, glitch, line height, faint lines
vec2 hauntTurn(vec2 p, vec2 pivot, float a) {
  float c = cos(a), s = sin(a);
  p -= pivot;
  return vec2(c * p.x + s * p.y, -s * p.x + c * p.y) + pivot;
}
float hauntTile(float i, vec2 p) {
  vec2 inside = step(vec2(0.0), p) * step(p, vec2(1.0));
  vec2 c = clamp(p, vec2(0.002), vec2(0.998));
  return inside.x * inside.y * texture2D(hauntAtlas, vec2((i + c.x) / 3.0, c.y)).r;
}
`;

const FRAGMENT = /* glsl */ `
{
  vec2 hUv = vEmissiveMapUv;
  // The glitch tears one thin band sideways.
  float band = hauntFx.y * (1.0 - step(0.03, abs(hUv.y - hauntFx.z)));
  vec2 sUv = hUv + vec2(band * 0.07, 0.0);
  vec2 body = hauntTurn(sUv - hauntBody.xy, vec2(0.35, 0.0), hauntBody.z);
  float dark;
  if (hauntArt > 0.5) {
    vec2 head = hauntTurn(body - vec2(hauntHead.y, 0.0), vec2(0.55, 0.5), hauntHead.x);
    vec2 hand = (sUv - vec2(0.84, 0.52)) / hauntHand.x + vec2(0.84, 0.52 + hauntHand.y);
    dark = max(max(hauntTile(0.0, body), hauntTile(1.0, head)), hauntHand.z * hauntTile(2.0, hand));
  } else {
    dark = texture2D(hauntMask, clamp(body, 0.0, 1.0)).r * step(body.y, 1.0);
  }
  // It forms grain by grain out of the static: the darker noise goes first.
  float noise = dot(texture2D(emissiveMap, hUv).rgb, vec3(0.3333));
  float formed = clamp(hauntStrength * 1.7 - noise * 0.7, 0.0, 1.0);
  // The TV is about 130 px wide in the room, so the shape is kept big and
  // clear: a firm edge on the (mip-blurred) art, a thin rim just outside it.
  float solid = smoothstep(0.15, 0.55, dark);
  float rim = smoothstep(0.02, 0.2, dark) * (1.0 - smoothstep(0.3, 0.6, dark));
  // The static turns blue-white and brighter while it is there, like the
  // reference's, and inside the shape it nearly goes out.
  float w = hauntFx.w;
  float lum = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
  vec3 bright = vec3(0.62, 0.82, 1.0) * lum * (1.0 + 2.2 * w);
  outgoingLight = mix(outgoingLight, bright, min(w * 1.5, 1.0)) * (1.0 - 0.97 * solid * formed);
  outgoingLight += vec3(0.7, 0.86, 1.0) * rim * formed * w * (5.0 * lum + 0.12);
  // One soft scan line across the shape, like the reference (thick enough
  // not to break into dashes), and the one glitch line as it drops away.
  float scan = 1.0 - smoothstep(0.004, 0.014, abs(hUv.y - 0.31));
  float line = 1.0 - smoothstep(0.003, 0.012, abs(hUv.y - hauntFx.z));
  outgoingLight += vec3(0.55, 0.7, 0.9) * (0.06 * w * scan * solid + 0.5 * hauntFx.y * line);
  outgoingLight *= 1.0 + 0.15 * hauntFx.x;
}
#include <opaque_fragment>`;

const byMaterialName = (room, name) => {
  let found = null;
  room.traverse((o) => {
    if (!found && o.isMesh && o.material?.name === name) found = o;
  });
  return found;
};

export function bindTv(room, { load = loadImage, url = CREATURE_URL } = {}) {
  const screen = byMaterialName(room, 'crt-screen');
  const u = {
    hauntMask: { value: tvMask() },
    hauntAtlas: { value: null },
    hauntStrength: { value: 0 },
    hauntArt: { value: 0 },
    hauntBody: { value: new THREE.Vector3() },
    hauntHead: { value: new THREE.Vector2() },
    hauntHand: { value: new THREE.Vector3(1, 0, 0) },
    hauntFx: { value: new THREE.Vector4() },
  };
  const material = screen.material;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL}`)
      .replace('#include <opaque_fragment>', FRAGMENT);
  };
  material.customProgramCacheKey = () => 'crt-haunt-318';
  material.needsUpdate = true;

  let image = null;
  let shown = null;
  // A pose held while the image was still loading (the review hook holds
  // one) switches from the stand-in to the creature once it is in.
  const ready = Promise.resolve().then(() => load(url)).catch(() => null).then((img) => {
    image = img;
    if (img && shown) binding.apply(shown);
    return Boolean(img);
  });
  function atlas() {
    if (!u.hauntAtlas.value && image) {
      u.hauntAtlas.value = paint(ATLAS.width, ATLAS.height, (ctx) => ctx.drawImage(image, 0, 0, ATLAS.width, ATLAS.height), { data: true });
    }
    return u.hauntAtlas.value;
  }

  screen.updateWorldMatrix(true, false);
  const sphere = screen.geometry.boundingSphere.clone().applyMatrix4(screen.matrixWorld);
  const binding = {
    anchor: { center: sphere.center, radius: sphere.radius * 0.9 },
    ready,
    // A pose with only `mask` (the TV reaction) shows the pressed still.
    apply(pose) {
      shown = pose;
      const p = { ...PRESSED, ...pose };
      u.hauntStrength.value = p.mask;
      u.hauntArt.value = atlas() ? 1 : 0;
      const body = u.hauntBody.value;
      body.x = 0.015 * p.sway;
      body.y = -0.95 * (1 - p.rise);
      body.z = 0.05 * p.sway;
      u.hauntHead.value.x = -0.14 * p.turn;
      u.hauntHead.value.y = 0.025 * p.turn;
      const hand = u.hauntHand.value;
      hand.x = 0.82 + 0.18 * p.press;
      hand.y = 0.24 * p.slide;
      hand.z = p.hand;
      const fx = u.hauntFx.value;
      fx.x = p.burst;
      fx.y = p.glitch;
      fx.z = p.line;
      // The static glows most while the creature is up in front of it, so a
      // screen of bright static with nothing in it never peaks the frame.
      fx.w = p.mask * (0.35 + 0.65 * p.rise);
    },
    rest() {
      shown = null;
      u.hauntStrength.value = 0;
      u.hauntFx.value.x = u.hauntFx.value.y = u.hauntFx.value.w = 0;
      u.hauntArt.value = 0;
      u.hauntAtlas.value?.dispose();
      u.hauntAtlas.value = null;
    },
  };
  return binding;
}
