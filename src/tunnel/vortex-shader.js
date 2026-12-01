// The vortex: one full-screen pass. The screen is read as
// the inside of a cylinder, so a pixel at radius r sees the wall at depth
// K / r, the same depth a fragment at that radius has: wall and fragments
// share one parallax. Layers, back to front:
//   1. smoke: domain-warped fbm in violet, lit amber from the right
//   2. paper ribbons: torn strips (thresholded fbm) wrapped round the wall,
//      with a burnt rim and a contact shadow on the smoke under them
//   3. dust: sparse warm specks in the wall's own coordinates
//   4. the throat: depth fog to the room's warm black, never a glow;
//      older years age the wall toward sepia (uAge)
//   5. the year: ink-eroded numerals from a soft glyph field
//   6. the iris: black paper torn open from the centre
// Then 2.5% grain and a ≤25% corner falloff.
import { NOISE_GLSL } from './glsl-noise.js';

export const VORTEX_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

export const VORTEX_FRAG = /* glsl */ `
precision highp float;
uniform vec2 uRes;
uniform float uTanHalf;   // tan(fov / 2) of the fragment camera
uniform float uWall;      // wall radius, world units
uniform float uTravel;
uniform float uSpin;
uniform float uTwist;
uniform float uIris;
uniform float uYear;
uniform float uYearScale;
uniform float uCollapse;
uniform float uGrain;
uniform float uBlack;
uniform float uAge;      // 0 for the 1990s, 1 for 1940: the wall yellows
uniform sampler2D uYearTex;
uniform float uYearAspect;
varying vec2 vUv;
${NOISE_GLSL}

const vec3 SHADOW = vec3(0.094, 0.027, 0.016);   // #180704
const vec3 VIOLET_DEEP = vec3(0.169, 0.137, 0.337); // #2b2356
const vec3 VIOLET = vec3(0.204, 0.227, 0.514);   // #343a83
const vec3 AMBER = vec3(1.0, 0.69, 0.4);         // #ffb066
const vec3 PUMPKIN = vec3(0.925, 0.318, 0.035);  // #ec5109
const vec3 CREAM = vec3(0.937, 0.890, 0.776);    // #efe3c6
const vec3 CHAR = vec3(0.17, 0.06, 0.025);

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  float r = max(length(p), 1e-4);
  float a = atan(p.y, p.x);
  // Depth of the wall seen at r: -z = wall * 0.5 / (tanHalf * r).
  float depth = uWall * 0.5 / (uTanHalf * r);
  float z = depth + uTravel;
  float tw = a + depth * uTwist + uSpin;
  vec2 ring = vec2(cos(tw), sin(tw));

  // Key from the right (the lamp), fill from the left (the window).
  float side = smoothstep(-0.7, 0.9, p.x / r);
  vec3 light = mix(VIOLET * 1.25, AMBER, side);

  // 1. smoke
  vec3 q = vec3(ring * 1.35, z * 0.32);
  vec3 warp = vec3(fbm(q * 1.2 + 3.1), fbm(q * 1.2 + 7.7), 0.0);
  float smoke = fbm(q * 1.6 + warp * 1.8);
  vec3 col = mix(VIOLET_DEEP * 0.35, mix(VIOLET_DEEP, VIOLET, side * 0.5) * 1.1, smoothstep(0.32, 0.78, smoke));
  col = mix(col, col * light * 1.4, 0.35 + 0.3 * smoke);

  // 2. paper ribbons, torn along fbm, stretched along the spiral
  vec3 bq = vec3(ring * 0.95, z * 0.55 + 0.2 * warp.x);
  float band = fbm(bq) + 0.18 * (smoke - 0.5);
  float under = fbm(bq + vec3(0.0, 0.0, -0.045)) + 0.18 * (smoke - 0.5);
  float cut = 0.6 - 0.05 * uCollapse;
  float rib = smoothstep(cut, cut + 0.012, band);
  float rim = rib * (1.0 - smoothstep(cut + 0.012, cut + 0.05, band));
  float shadow = smoothstep(cut - 0.02, cut + 0.03, under) * (1.0 - rib);
  col *= 1.0 - 0.55 * shadow;
  float fibre = vnoise(vec3(tw * 40.0, z * 3.0, 1.0)) * 0.5 + vnoise(vec3(tw * 120.0, z * 9.0, 2.0)) * 0.5;
  vec3 paper = CREAM * (0.78 + 0.22 * fibre) * light * (0.55 + 0.45 * smoothstep(cut, cut + 0.3, band));
  // Print-through: faint columns of type on some strips, never readable.
  float columns = step(0.5, fract(z * 2.1)) * step(0.62, vnoise(vec3(tw * 18.0, floor(z * 2.1), 5.0)));
  float lines = step(0.55, fract(z * 34.0)) * columns;
  paper *= 1.0 - 0.18 * lines;
  paper = mix(paper, CHAR, rim * 0.85);
  col = mix(col, paper, rib);

  // 3. dust specks
  vec2 cell = vec2(tw * 9.549, z * 5.0);
  vec2 ci = floor(cell);
  float h = hash31(vec3(ci, 3.0));
  vec2 jitter = vec2(hash31(vec3(ci, 7.0)), hash31(vec3(ci, 11.0)));
  float speck = step(0.93, h) * (1.0 - smoothstep(0.04, 0.09, length(fract(cell) - jitter)));
  col = mix(col, mix(PUMPKIN, CREAM, h * h) * light, speck * 0.8);

  // 4. the throat: depth fog to warm black; the near rim darkens a little
  float fog = smoothstep(0.03, 0.26 + 0.12 * uCollapse, r);
  col = mix(SHADOW * 0.6, col, fog);
  float corner = smoothstep(0.55, 1.05, length(p * vec2(0.85, 1.0)));
  col *= 1.0 - 0.25 * corner;

  // Era: older years age the wall toward foxed sepia, never grey; the
  // year itself stays cream.
  float lumW = dot(col, vec3(0.3, 0.59, 0.11));
  col = mix(col, lumW * vec3(1.25, 1.0, 0.72), 0.42 * uAge);

  // 5. the year: a soft glyph field, thresholded against noise, so the
  // numerals condense out of the dark with a ragged, inky edge.
  vec2 yuv = p / uYearScale;
  yuv.x /= uYearAspect;
  yuv += 0.5;
  if (uYear > 0.0 && yuv.x > 0.0 && yuv.x < 1.0 && yuv.y > 0.0 && yuv.y < 1.0) {
    float field = texture2D(uYearTex, yuv).r;
    float n = fbm3(vec3(p * 26.0, 4.0)) - 0.5;
    float th = mix(1.08, 0.5, uYear);
    float ink = smoothstep(th, th + 0.025, field + n * 0.32);
    float edge = ink * (1.0 - smoothstep(th + 0.025, th + 0.12, field + n * 0.32));
    float grainY = vnoise(vec3(p * 300.0, 9.0));
    vec3 yearCol = CREAM * mix(vec3(0.92, 0.82, 0.68), AMBER, 0.25) * (0.86 + 0.14 * grainY);
    yearCol = mix(yearCol, CHAR * 2.0, edge * 0.7);
    col = mix(col, yearCol, ink);
  }

  // 6. the iris: black paper torn open from the centre
  float tear = fbm3(vec3(cos(a) * 2.2, sin(a) * 2.2, 0.7)) - 0.5;
  float irisR = uIris * 1.25 * (1.0 + 0.55 * tear) - 0.02;
  float open = 1.0 - smoothstep(irisR - 0.006, irisR, r);
  float charRim = open * smoothstep(irisR - 0.035, irisR - 0.006, r);
  col = mix(col, CHAR, charRim * 0.9);
  // Not yet open: black paper, not a void. Its fibre and creased sheen
  // catch the room's split light, so the folded-back corners land on a
  // surface that the iris then tears.
  float pf = fbm3(vec3(p * vec2(5.0, 1.4), 2.0)) * 0.6 + vnoise(vec3(p * vec2(180.0, 40.0), 3.0)) * 0.4;
  float crease = abs(fbm3(vec3(p * 2.4, 6.0)) - 0.5);
  float sheen = 1.0 - smoothstep(0.0, 0.05, crease);
  vec3 blackPaper = SHADOW * (0.55 + 0.6 * pf) + light * 0.035 * sheen * (0.4 + side);
  col = mix(blackPaper, col, open);

  // grain, new pattern 12 times a second (uGrain is the frame index)
  float g = hash31(vec3(gl_FragCoord.xy, uGrain)) - 0.5;
  col += g * 0.025;
  col *= 1.0 - uBlack;
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}`;
