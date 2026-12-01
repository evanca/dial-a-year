import { GLASS } from './props/lava-lamp.js';

// GLSL for the lava lamp's wax, painted by the glass's fragment shader
// (lava-drift.js). Everything is drawn in a plane through the lamp's axis
// that faces the camera: x across the glass, y up from its bottom, in the
// lamp's units, so blobs stay round from any view.

// Calm wax, [x, y, radius, height ÷ width] and its drift [rise in m,
// 1 ÷ period in s, sway in m]. The first is the pool on the bottom of the
// glass, which only breathes; the rest rise and sink on their own loops.
const BLOBS = [
  [[0, 0.06, 0.27, 0.45], [0.012, 1 / 31, 0.01]],
  [[0.02, 0.36, 0.17, 0.8], [0.08, 1 / 26, 0.02]],
  [[-0.03, 0.73, 0.15, 0.62], [0.1, 1 / 19, 0.02]],
  [[0.06, 1.03, 0.115, 0.7], [0.07, 1 / 23, 0.015]],
  [[-0.06, 1.25, 0.075, 0.85], [0.04, 1 / 17, 0.012]],
  [[0.17, 0.9, 0.05, 1], [0.07, 1 / 29, 0.01]],
  [[-0.17, 0.52, 0.055, 1], [0.06, 1 / 21, 0.012]],
];
// How the atlas frames are drawn against their sRGB values (red, green,
// blue): brighter, with green held down so the tone mapping keeps them hot
// magenta and not pale pink.
const FACE_GAIN = [1.8, 0.5, 1.45];
// The atlas: frames 3 to 7 of the sprite sheet side by side, each the glass
// from rim to rim (7 % trimmed each side), so it fits any glass profile.
const FACE_FRAMES = 5;
const FACE_TRIM = 0.93;

const f = (n) => Number(n).toFixed(5);
const vec = (k, list) => `vec${k}(${list.map(f).join(', ')})`;

export const WAX_VERTEX_COMMON = /* glsl */ `
uniform vec3 uLampOrigin;
varying vec3 vLavaPos;`;

export const WAX_VERTEX = /* glsl */ `
vLavaPos = (modelMatrix * vec4(transformed, 1.0)).xyz - uLampOrigin;`;

export const WAX_FRAGMENT_COMMON = /* glsl */ `
uniform float uTime;
uniform float uWaxLag;
uniform float uWaxHeld;
uniform float uWaxFrozen;
uniform float uWaxSink;
uniform vec3 uLampOrigin;
uniform float uFaceStage;
uniform float uFaceStrength;
uniform float uFaceAtlasOn;
uniform sampler2D uFaceAtlas;
varying vec3 vLavaPos;
const float GLASS_BOTTOM = ${f(GLASS.bottom)};
const float GLASS_HEIGHT = ${f(GLASS.height)};
const vec2 PROFILE[${GLASS.profile.length}] = vec2[](${GLASS.profile.map((p) => vec(2, p)).join(', ')});
const vec4 BLOB[${BLOBS.length}] = vec4[](${BLOBS.map(([b]) => vec(4, b)).join(', ')});
const vec3 DRIFT[${BLOBS.length}] = vec3[](${BLOBS.map(([, d]) => vec(3, d)).join(', ')});

float glassRadius(float h) {
  float r = PROFILE[0].y;
  for (int i = 1; i < ${GLASS.profile.length}; i++) {
    float k = clamp((h - PROFILE[i - 1].x) / (PROFILE[i].x - PROFILE[i - 1].x), 0.0, 1.0);
    if (h >= PROFILE[i - 1].x) r = mix(PROFILE[i - 1].y, PROFILE[i].y, k);
  }
  return r;
}
float waxMin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
float oval(vec2 p, vec2 c, vec2 ab) {
  return (length((p - c) / ab) - 1.0) * min(ab.x, ab.y);
}
float columnX(float y, float t) {
  return 0.055 * sin(y * 6.0 - t * 0.35) + 0.02 * sin(y * 13.0 + t * 0.21);
}

// The calm wax at wax clock t. Gather 0…1 pulls the free blobs to the
// middle as the face forms.
float calmWax(vec2 p, float t, float gather) {
  float d = 1e3;
  for (int i = 0; i < ${BLOBS.length}; i++) {
    vec4 b = BLOB[i];
    vec3 m = DRIFT[i];
    float a = 6.2831853 * t * m.y + float(i) * 1.7;
    vec2 c = vec2(b.x + m.z * sin(a * 0.7 + 1.3), b.y + m.x * sin(a));
    float rest = b.z * b.w;
    c.y -= uWaxSink * max(0.0, c.y - rest);
    if (i > 0) c = mix(c, vec2(0.0, 0.6 * GLASS_HEIGHT), gather * 0.7);
    d = waxMin(d, oval(p, c, vec2(b.z, b.z * b.w)), 0.05);
  }
  // The wavy column rises out of the pool and falls back on a slow loop.
  float top = mix(0.05, 0.45, 0.5 + 0.5 * sin(6.2831853 * t / 37.0)) * GLASS_HEIGHT * (1.0 - 0.8 * uWaxSink);
  float w = mix(0.075, 0.042, clamp(p.y / GLASS_HEIGHT, 0.0, 1.0));
  float column = max(abs(p.x - columnX(p.y, t)) - w, p.y - top);
  column = min(column, length(vec2(p.x - columnX(top, t), p.y - top)) - w);
  return waxMin(d, column, 0.06);
}

// The face drawn from shapes, while the atlas is not there (weak load,
// failed load): a long head, wide eyes, a mouth that opens, drips.
const vec2 FACE_AT = vec2(0.0, 0.58 * ${f(GLASS.height)});
const vec2 EYE_L = vec2(-0.085, 0.15);
const vec2 EYE_R = vec2(0.085, 0.13);
float waxFace(vec2 p, float open) {
  vec2 c = FACE_AT;
  float head = oval(p, c, vec2(0.2, 0.43));
  for (int i = 0; i < 4; i++) {
    float x = (float(i) - 1.5) * 0.1;
    head = waxMin(head, oval(p, vec2(x, c.y - 0.4 - 0.04 * mod(float(i), 2.0)), vec2(0.022, 0.1)), 0.04);
  }
  float sockets = min(abs(oval(p, c + EYE_L, vec2(0.052, 0.062))), abs(oval(p, c + EYE_R, vec2(0.047, 0.056)))) - 0.01;
  float mouth = oval(p, c + vec2(0.0, -0.17 + 0.04 * open), vec2(0.055 + 0.02 * open, 0.05 + 0.11 * open));
  return max(head, -min(sockets, mouth));
}

// Where the glass meets what is behind it, across the camera: 1 inside,
// fading to 0 over the last 1.5 pixels of the outline.
float lavaAcross() {
  float h = (vLavaPos.y - GLASS_BOTTOM) / GLASS_HEIGHT;
  vec2 toCamera = normalize(cameraPosition.xz - uLampOrigin.xz);
  return dot(vLavaPos.xz, vec2(toCamera.y, -toCamera.x)) / glassRadius(clamp(h, 0.0, 1.0));
}
float lavaEdge() {
  float u = abs(lavaAcross());
  return 1.0 - smoothstep(1.0 - 1.5 * fwidth(u), 1.0, u);
}

vec3 lavaPaint() {
  float h = (vLavaPos.y - GLASS_BOTTOM) / GLASS_HEIGHT;
  float radius = glassRadius(clamp(h, 0.0, 1.0));
  vec2 toCamera = normalize(cameraPosition.xz - uLampOrigin.xz);
  float x = dot(vLavaPos.xz, vec2(toCamera.y, -toCamera.x));
  float u = clamp(x / radius, -1.0, 1.0);
  vec2 p = vec2(x, vLavaPos.y - GLASS_BOTTOM);
  float t = mix(uTime - uWaxLag, uWaxHeld, uWaxFrozen);

  // Stage 0 calm, 1…5 the atlas frames, 6 calm again.
  float faceIn = clamp(uFaceStage, 0.0, 1.0) * clamp(6.0 - uFaceStage, 0.0, 1.0) * uFaceStrength;
  float drawn = faceIn * (1.0 - uFaceAtlasOn);
  float open = clamp(uFaceStage / 3.0, 0.0, 1.0) * clamp(5.0 - uFaceStage, 0.0, 1.0);
  float d = mix(calmWax(p, t, faceIn), waxFace(p, open), drawn);

  // Liquid: deep magenta, brighter over the bulb, the glass edge lit.
  float rim = smoothstep(0.72, 1.0, abs(u));
  vec3 liquid = mix(vec3(0.11, 0.004, 0.085), vec3(0.26, 0.01, 0.19), 1.0 - smoothstep(0.0, 0.35, h));
  liquid += vec3(0.5, 0.05, 0.34) * rim * rim;

  // Wax: glossy, lit from the upper left, darker at its edges.
  float aa = max(fwidth(d), 1e-4);
  float inside = 1.0 - smoothstep(-aa, aa, d);
  float depth = clamp(-d / 0.05, 0.0, 1.0);
  vec2 slope = vec2(dFdx(d), dFdy(d));
  vec2 out2 = dot(slope, slope) > 1e-12 ? normalize(slope) : vec2(0.0);
  vec3 n = normalize(vec3(out2 * (1.0 - depth), 0.3 + depth));
  float lit = clamp(dot(n, normalize(vec3(-0.35, 0.55, 0.75))), 0.0, 1.0);
  vec3 wax = mix(vec3(0.45, 0.01, 0.3), vec3(1.5, 0.07, 0.9), lit) + vec3(0.9, 0.35, 0.7) * pow(lit, 10.0);
  vec2 pupil = vec2(0.012, -0.01);
  float pupils = min(length(p - FACE_AT - EYE_L - pupil), length(p - FACE_AT - EYE_R - pupil));
  wax *= mix(1.0, 0.08, drawn * (1.0 - smoothstep(0.012, 0.02, pupils)));
  float halo = exp(-max(d, 0.0) / 0.035);
  vec3 color = mix(liquid + vec3(0.14, 0.006, 0.1) * halo, wax, inside);

  if (uFaceAtlasOn > 0.5 && faceIn > 0.0) {
    float frame = clamp(uFaceStage, 1.0, 5.0) - 1.0;
    float a = floor(frame);
    float b = min(a + 1.0, ${f(FACE_FRAMES - 1)});
    float across = clamp((u / ${f(FACE_TRIM)}) * 0.5 + 0.5 + 0.004 * sin(h * 23.0 + uTime * 2.3), 0.006, 0.994);
    float up = clamp(h, 0.004, 0.996);
    vec3 fa = texture2D(uFaceAtlas, vec2((a + across) / ${f(FACE_FRAMES)}, up)).rgb;
    vec3 fb = texture2D(uFaceAtlas, vec2((b + across) / ${f(FACE_FRAMES)}, up)).rgb;
    // A little more contrast: deep liquid, hot wax.
    vec3 face = pow(mix(fa, fb, smoothstep(0.0, 1.0, frame - a)), vec3(1.35)) * ${vec(3, FACE_GAIN)} + vec3(0.5, 0.05, 0.34) * rim * rim;
    color = mix(color, face, faceIn);
  }
  return color;
}`;
