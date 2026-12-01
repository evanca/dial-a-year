import * as THREE from 'three';
import { FACE_TEX, FACE_GLOW } from '../room/props/pumpkin-face-layout.js';

// Scene binding for the pumpkin flame. See bind-desk.js for the
// contract. The flame is the light in the jack-o'-lanterns' carved faces
// (props/pumpkin.js draws it as an emissive map), so the lean lives in
// their own shader, like the TV silhouette: a few uniforms, no mesh, no
// new light, no draw call. At rest the shader passes the map through
// untouched and the desk pumpkin's practical light stays where it was.
//
// While it leans, the face's light is redrawn from the same map: its hot
// centre slides toward the side of the face that looks at the camera, the
// flame's tongue shows in the mouth tilted that way and foreshortened (it
// points out at the player), and the cooler far side sinks to embers. The
// map still masks it, so light only ever shows through the carved holes.

// The face texture (512 × 256, props/pumpkin.js — FACE_TEX/FACE_GLOW), in
// canvas pixels: the glow's centre and radius, and the flame's base under
// the grin. TEX and GLOW come from pumpkin.js; FLAME is an approximation
// of where the grin sits in the texture (the grin base is at h*0.86 ≈ 220).
const TEX = FACE_TEX;
const GLOW = FACE_GLOW;
const FLAME = { y: 218, height: 80, width: 20 };
// The hot centre slides at most this far toward the player (just past the
// near eye's middle), and the flame tilts this far (radians) at full lean.
const MAX_SLIDE = 40;
const TILT = 0.55;
// The desk pumpkin's practical light (high tier only, lights.js) sits just
// in front of its face. As the flame leans it follows the flame out toward
// the player, by up to this far, and dims to this share, so the hot spot it
// paints on the skin spreads onto the desk in front and the carved face
// shows through it. It never rises above its rest level.
const PRACTICAL = { reach: 0.2, dim: 0.85 };

const fragmentPars = /* glsl */ `
uniform float hauntLean;
uniform float hauntSlide;
uniform float hauntTilt;
uniform float hauntGlow;
uniform vec3 hauntEdge;
uniform vec3 hauntCore;

// The carved face's light while the flame leans; carved is the map's own
// value there (0 in the skin, 1 in the holes).
vec3 hauntLeanFace(vec2 uv, float carved) {
  float a = abs(hauntLean);
  float g = hauntGlow;
  vec2 p = vec2(uv.x * ${TEX.w.toFixed(1)}, (1.0 - uv.y) * ${TEX.h.toFixed(1)});
  // The glow: its centre slides toward the player and a little up, and
  // tightens around it.
  vec2 c = vec2(${GLOW.x.toFixed(1)} + hauntSlide * hauntLean, ${GLOW.y.toFixed(1)} - 8.0 * g);
  float reach = ${(GLOW.outer - GLOW.inner).toFixed(1)} - 14.0 * g;
  float heat = 1.0 - clamp((length(p - c) - ${GLOW.inner.toFixed(1)}) / reach, 0.0, 1.0);
  // The flame's tongue, standing on the candle under the grin, tilted by
  // hauntTilt and shortened as it points out of the face.
  vec2 q = p - vec2(${GLOW.x.toFixed(1)} + 0.35 * hauntSlide * hauntLean, ${FLAME.y.toFixed(1)});
  vec2 up = vec2(sin(hauntTilt), -cos(hauntTilt));
  vec2 across = vec2(cos(hauntTilt), sin(hauntTilt));
  float t = dot(q, up) / (${FLAME.height.toFixed(1)} - 14.0 * a);
  float w = ${FLAME.width.toFixed(1)} * max(1.05 - t, 0.05);
  float d = length(vec2(dot(q, across) / w, (t - 0.3) / 0.7));
  float flame = a * (1.0 - smoothstep(0.7, 1.0, d));
  vec3 flameCol = mix(hauntEdge, hauntCore, 1.0 - smoothstep(0.0, 0.6, d));
  // Away from the flame the face cools to embers, so its tongue shows
  // against a dark mouth: the light is moved toward the player, not added.
  // The embers follow hauntGlow, which comes back slower than the flame.
  vec3 col = mix(hauntEdge, hauntCore, heat) * mix(1.0, 0.1 + 0.55 * heat, g);
  col = mix(col, flameCol, flame);
  return carved * col;
}
`;

const fragmentMain = /* glsl */ `
#ifdef USE_EMISSIVEMAP
  vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
  vec3 hauntFace = emissiveColor.rgb;
  float hauntAmount = max( abs( hauntLean ), hauntGlow );
  if ( hauntAmount > 0.0 ) {
    float carved = clamp( emissiveColor.r, 0.0, 1.0 );
    hauntFace = mix( hauntFace, hauntLeanFace( vEmissiveMapUv, carved ), smoothstep( 0.0, 0.12, hauntAmount ) );
  }
  totalEmissiveRadiance *= hauntFace;
#endif
`;

// The canvas gradient's two ends (props/pumpkin.js), in linear colour.
const EDGE = new THREE.Color('#ff9a30');
const CORE = new THREE.Color('#fff2c0');

function meshOf(room, material) {
  let found = null;
  room.traverse((o) => {
    if (!found && o.isMesh && o.material === material) found = o;
  });
  return found;
}

// How far (canvas px) the face's centre must slide to face the camera:
// where around the lathe (props/pumpkin.js) the camera is, from the face's
// meridian at u = 0.5. LatheGeometry puts u at (sin φ, cos φ) in x and z,
// and the body is turned half a turn so the face looks down +z. The room
// merges each pumpkin's body into a mesh of its own material (mergeStatic),
// so the mesh's frame is the room's and its bounds are the pumpkin's.
const local = new THREE.Vector3();
function slideToward(mesh, centre, camera) {
  camera.getWorldPosition(local);
  mesh.worldToLocal(local).sub(centre);
  const u = (Math.atan2(-local.x, -local.z) / (2 * Math.PI) + 1) % 1;
  return THREE.MathUtils.clamp((u - 0.5) * TEX.w, -MAX_SLIDE, MAX_SLIDE);
}

function leanShader(material) {
  const uniforms = {
    hauntLean: { value: 0 },
    hauntSlide: { value: 0 },
    hauntTilt: { value: 0 },
    hauntGlow: { value: 0 },
    hauntEdge: { value: EDGE },
    hauntCore: { value: CORE },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${fragmentPars}`)
      .replace('#include <emissivemap_fragment>', fragmentMain);
  };
  material.customProgramCacheKey = () => 'pumpkin-flame';
  material.needsUpdate = true;
  return uniforms;
}

// The practical that lights the desk pumpkin (lights.js tags it with the
// pumpkins' lights-out channel), or null on tiers without practical lights.
function practicalOf(lights) {
  const entry = lights?.practicals?.find((p) => p.channel === 'pumpkins');
  return entry ? { entry, base: entry.base, position: entry.light.position.clone() } : null;
}

export function bindPumpkin(room, camera, lights) {
  const { pumpkin, shelfCandle } = room.userData.items;
  const faces = [pumpkin[0], shelfCandle[0]].map((material) => {
    const mesh = meshOf(room, material);
    mesh.updateWorldMatrix(true, false);
    mesh.geometry.computeBoundingSphere();
    return { mesh, centre: mesh.geometry.boundingSphere.center.clone(), uniforms: leanShader(material) };
  });
  // The shelf pumpkin is in both the laptop and the phone framing.
  const shelf = faces[1].mesh;
  const sphere = shelf.geometry.boundingSphere.clone().applyMatrix4(shelf.matrixWorld);
  // Both pumpkins are the haunt's hover and tap area: the desk one
  // too, though the in-view check follows the shelf one.
  const desk = faces[0].mesh;
  const deskSphere = desk.geometry.boundingSphere.clone().applyMatrix4(desk.matrixWorld);
  const practical = practicalOf(lights);
  const toCamera = new THREE.Vector3();
  const set = (lean, sway, glow) => {
    if (practical) {
      // The glow sync (lights.js) sets the light from `base` every frame.
      // It follows `glow`, so it comes back as slowly as the face does.
      practical.entry.base = practical.base * (1 - (1 - PRACTICAL.dim) * glow);
      camera.getWorldPosition(toCamera).sub(practical.position).normalize();
      practical.entry.light.position.copy(practical.position).addScaledVector(toCamera, PRACTICAL.reach * glow);
    }
    for (const { mesh, centre, uniforms } of faces) {
      const slide = lean === 0 && glow === 0 ? 0 : slideToward(mesh, centre, camera);
      uniforms.hauntLean.value = lean;
      uniforms.hauntSlide.value = slide;
      // Seen from the side it leans sideways; seen head-on it mostly
      // points out at the player (the shader shortens it).
      const side = Math.max(0.4, Math.abs(slide) / MAX_SLIDE);
      uniforms.hauntTilt.value = Math.sign(slide) * (TILT * side * lean + sway);
      uniforms.hauntGlow.value = glow;
    }
  };
  return {
    anchor: { center: sphere.center, radius: sphere.radius },
    areaAnchors: [{ center: deskSphere.center, radius: deskSphere.radius }],
    apply({ lean, sway, glow }) {
      set(lean, sway, glow);
    },
    rest() {
      set(0, 0, 0);
    },
  };
}
