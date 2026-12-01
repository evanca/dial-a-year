// One drifting fragment. Its outline is cut by the same
// rule as the board dust's erosion map (src/board/erosion.js): distance from
// the paper's edge plus seeded fbm, thresholded. `uTear` says how ragged
// the cut is; `uCrumble` raises the threshold as the fragment passes the
// camera, so it comes apart from its edges instead of popping out. Lit by
// the room's split: amber from the right, violet from the left; fogged
// into the throat's warm black with depth.
import { NOISE_GLSL } from './glsl-noise.js';

export const FRAGMENT_VERT = /* glsl */ `
varying vec2 vUv;
varying float vDepth;
varying vec3 vNormalV;
varying float vSide;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDepth = -mv.z;
  vNormalV = normalize(normalMatrix * normal);
  vSide = (modelMatrix * vec4(position, 1.0)).x;
  gl_Position = projectionMatrix * mv;
}`;

export const FRAGMENT_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uMap;
uniform float uSeed;
uniform float uTear;
uniform float uCutout;
uniform float uCrumble;
uniform float uOpacity;
uniform float uAspect;
varying vec2 vUv;
varying float vDepth;
varying vec3 vNormalV;
varying float vSide;
${NOISE_GLSL}

const vec3 SHADOW = vec3(0.094, 0.027, 0.016);
const vec3 AMBER = vec3(1.0, 0.72, 0.45);
const vec3 VIOLET = vec3(0.47, 0.5, 0.86);

void main() {
  vec2 e = min(vUv, 1.0 - vUv) * vec2(uAspect, 1.0);
  float edge = min(e.x, e.y) / min(uAspect, 1.0);
  float n = fbm(vec3(vUv * vec2(uAspect, 1.0) * 7.0, uSeed));
  float keep = edge * 2.4 + (n - 0.5) * (0.06 + 0.5 * uTear) - (0.015 + 0.03 * uTear);
  float th = uCrumble * 1.1;
  float alpha = smoothstep(th, th + 0.01, keep);
  float scorch = alpha * (1.0 - smoothstep(th + 0.01, th + 0.06, keep)) * step(0.001, uCrumble);
  vec4 tex = texture2D(uMap, vUv);
  if (uCutout > 0.5) alpha *= tex.a;
  if (alpha < 0.02) discard;
  vec3 col = tex.rgb;
  if (!gl_FrontFacing) {
    float f = fbm(vec3(vUv * vec2(40.0, 9.0), uSeed + 3.0));
    col = vec3(0.86, 0.8, 0.68) * (0.85 + 0.2 * f) * 0.8;
  }
  float side = smoothstep(-1.4, 1.4, vSide);
  vec3 light = mix(VIOLET, AMBER, side);
  float face = 0.55 + 0.45 * abs(vNormalV.z);
  col *= light * face;
  col = mix(col, vec3(0.16, 0.06, 0.03), scorch * 0.9);
  float fog = smoothstep(4.0, 30.0, vDepth);
  col = mix(col, SHADOW * 0.6, fog);
  gl_FragColor = vec4(col, alpha * uOpacity * (1.0 - fog * 0.6));
}`;
