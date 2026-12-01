// The room plate's material. Front: the last S05 frame,
// pinched inward as the room stretches. Back: kraft paper with the room
// faintly printed through, mirrored, as a photo's back shows its image.
// `aHinge` is 0 on a flap's crease and 1 at its corner, for the crease
// shadow. Values are sRGB throughout (no colour-space conversion).
import { NOISE_GLSL } from './glsl-noise.js';

export const FOLD_VERT = /* glsl */ `
attribute float aHinge;
uniform float uCurl;   // 0 flat; the tip lags the crease by uCurl * reach
uniform float uReach;  // the flap's crease-to-corner distance
varying vec2 vUv;
varying float vHinge;
varying vec3 vNormalV;
varying float vBend;
void main() {
  vUv = uv;
  vHinge = aHinge;
  vec3 p = position;
  p.z -= uCurl * uReach * aHinge * aHinge;
  // The curl's slope, for shading: the bent part turns from the light.
  vBend = uCurl * 2.0 * aHinge;
  vNormalV = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

export const FOLD_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uMap;
uniform vec4 uCrop;      // uv offset (xy) and scale (zw) for a cover fit
uniform float uPinch;
uniform float uFade;
varying vec2 vUv;
varying float vHinge;
varying vec3 vNormalV;
varying float vBend;
${NOISE_GLSL}

vec3 room(vec2 uv) {
  vec2 c = uv - 0.5;
  float d = length(c);
  // Inward pinch: the middle recedes, the edges are dragged after it.
  uv = 0.5 + c * (1.0 - uPinch * 0.16 * (1.0 - d));
  return texture2D(uMap, uCrop.xy + uv * uCrop.zw).rgb;
}

void main() {
  float face = abs(vNormalV.z);
  float crease = smoothstep(0.0, 0.07, vHinge);
  vec3 col;
  if (gl_FrontFacing) {
    col = room(vUv) * (0.45 + 0.55 * face);
  } else {
    // The back of a print: kraft fibre, the room ghosted through in reverse,
    // soft wrinkle ridges, darker toward the crease where the fold shades it.
    float fibre = fbm(vec3(vUv * vec2(70.0, 16.0), 2.0));
    float fleck = step(0.86, vnoise(vec3(vUv * 420.0, 4.0)));
    vec3 kraft = vec3(0.58, 0.42, 0.27) * (0.8 + 0.34 * fibre) * (1.0 - 0.18 * fleck);
    vec3 through = room(vec2(1.0 - vUv.x, vUv.y));
    float lum = dot(through, vec3(0.3, 0.59, 0.11));
    float ghost = smoothstep(0.08, 0.7, lum);
    col = kraft * mix(vec3(0.72, 0.6, 0.5), vec3(1.08, 0.98, 0.86), ghost);
    float ridge = fbm3(vec3(vUv * vec2(3.0, 9.0), 8.0));
    float wrinkle = smoothstep(0.0, 0.5, abs(ridge - 0.5) * 6.0);
    col *= 0.8 + 0.2 * wrinkle;
    // Split light: amber from the right, violet from the left.
    vec3 light = mix(vec3(0.62, 0.62, 0.95), vec3(1.08, 0.86, 0.66), smoothstep(0.1, 0.9, vUv.x));
    col *= light * (0.45 + 0.55 * face) * (1.0 - 0.45 * clamp(vBend, 0.0, 1.0));
    col *= 0.55 + 0.45 * smoothstep(0.0, 0.5, vHinge);
  }
  col *= 0.55 + 0.45 * crease;
  gl_FragColor = vec4(col * (1.0 - uFade), 1.0);
}`;
