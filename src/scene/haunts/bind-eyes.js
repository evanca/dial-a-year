import * as THREE from 'three';
import { WALL_Z, WALL_THICKNESS } from '../room/shell.js';

// Scene binding for the eyes in the wall. See bind-desk.js for
// the contract. One plane on the wall under the corkboard, between the
// phone and the lava lamp: a soft dark and two heavy-lidded eyes drawn in
// one shader (deep sockets, lids, lash line, veined sclera, a pale grey
// iris with its fibres, the pupil, a wet highlight), in a dark that takes
// the lava lamp's purple. No light, no shadow caster, one
// draw call while it shows. Built once and hidden at rest, like the other
// haunts: the start-up warm-up (warmup.js) compiles its shader before
// it first shows, and a play only sets uniforms, so nothing is allocated
// per play and nothing grows.
//
// Weak devices (the low haunt tier) get the same eyes without the veins and
// iris fibres, the two noise lookups that cost the most per pixel.

// Plane size in world units and its centre on the wall: under the board's
// left half, above the phone (corkboard.js BOARD; the desk top is y 0).
const WIDTH = 3.2;
const HEIGHT = 1.7;
const X = 1.2;
const Y = 1.75;
const Z = WALL_Z + WALL_THICKNESS / 2 + 0.015;
// The eyes, from the plane's centre: half the gap between them, each eye's
// half width and half height when open, and the iris radius.
const EYE = { apart: 0.54, a: 0.3, b: 0.13, iris: 0.1 };
// Where the eyes look before they find the phone: up and left, toward the
// window. A direction's x and y, as for the targets below.
const AWAY = new THREE.Vector2(-0.8, 0.28);
// The twitch's jerks are in the same units.
const MAX_GAZE = 0.95;

const f = (x) => x.toFixed(4);

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const fragmentShader = /* glsl */ `
uniform float uGlow;
uniform float uOpen;
uniform float uDark;
uniform vec4 uGaze;
uniform float uPupil;
varying vec2 vUv;

const vec2 SIZE = vec2(${f(WIDTH)}, ${f(HEIGHT)});
const float APART = ${f(EYE.apart)};
const float A = ${f(EYE.a)};
const float B = ${f(EYE.b)};
const float IRIS = ${f(EYE.iris)};

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 g = fract(p);
  g = g * g * (3.0 - 2.0 * g);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), g.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), g.x), g.y);
}
float bump(float x, float w) { return exp(-(x * x) / (w * w)); }

// The lids, in an eye's own frame: u from -1 (outer corner) to 1 (inner
// corner), y up. Shut, both lids meet on a line that sags a little; the
// inner corners sit a touch low, which reads as a glare.
float shutLine(float u) { return -B * 0.3 * pow(max(1.0 - u * u, 0.0), 0.8) - 0.014 * u; }
float upperLid(float u, float lid) {
  float open = B * pow(max(1.0 - u * u, 0.0), 0.7) * (1.0 + 0.12 * u) - 0.014 * u;
  return mix(shutLine(u), open, lid);
}
float lowerLid(float u, float lid) {
  float open = -B * 0.78 * pow(max(1.0 - u * u, 0.0), 0.85) * (1.0 - 0.12 * u) - 0.014 * u;
  return mix(shutLine(u) - 0.002, open, smoothstep(0.0, 0.6, lid));
}

// One eye at c; side 1 when its inner corner is to the right. gaze: where
// it looks, a direction's x and y; droop: how much of uOpen its lid opens
// (the two are not the same, which is half of what makes them wrong).
// Premultiplied colour and coverage.
vec4 eye(vec2 p, vec2 c, float side, vec2 gaze, float droop, float seed) {
  vec2 q = p - c;
  vec2 m = vec2(q.x * side, q.y);
  float u = m.x / A;
  float lid = uOpen * droop;
  float yU = upperLid(u, lid);
  float yL = lowerLid(u, lid);
  float aa = fwidth(q.y) * 1.2;
  float inside = (1.0 - smoothstep(0.98, 1.0, abs(u)))
    * smoothstep(yL - aa, yL + aa, m.y) * (1.0 - smoothstep(yU - aa, yU + aa, m.y));
  float underLid = yU - m.y;

  // The sclera: yellowed, darker into the corners and under the upper lid,
  // bloodshot toward the corners, pink at the inner one.
  vec3 sclera = vec3(0.68, 0.62, 0.54);
  sclera = mix(sclera, vec3(0.62, 0.27, 0.22), smoothstep(0.45, 1.0, abs(u)) * 0.55);
  sclera = mix(sclera, vec3(0.6, 0.24, 0.24), smoothstep(0.78, 1.0, u) * 0.7);
#ifndef CHEAP
  // Veins: the contour lines of a noise, thicker and redder at the corners.
  vec2 vp = m * 12.0 + seed;
  float n = noise(vp) * 0.65 + noise(vp * 2.3 + 3.1) * 0.35;
  float w = fwidth(n) * 0.8 + 0.06;
  float vein = (1.0 - smoothstep(0.0, w, abs(n - 0.5))) * smoothstep(0.15, 0.8, abs(u));
  sclera = mix(sclera, vec3(0.45, 0.05, 0.04), vein * 0.9);
#endif
  vec3 ball = sclera * (1.0 - 0.7 * u * u) * mix(0.12, 1.0, smoothstep(0.0, 0.11, underLid));

  // The iris, slid toward where the eye looks and foreshortened as it turns.
  vec2 d = q - gaze * vec2(A * 0.55, B * 0.7);
  d /= vec2(1.0 - 0.3 * abs(gaze.x), 1.0 - 0.3 * abs(gaze.y));
  float r = length(d) / IRIS;
  float ra = fwidth(r) * 1.2;
  float irisMask = 1.0 - smoothstep(1.0 - ra, 1.0 + ra, r);
  float pupilR = 0.45 * uPupil;
  vec3 iris = mix(vec3(0.56, 0.58, 0.6), vec3(0.18, 0.19, 0.22), smoothstep(pupilR, 0.85, r));
#ifndef CHEAP
  // Fibres: a noise that changes around the iris, not across it.
  vec2 dir = d / max(length(d), 1e-4);
  float fib = noise(dir * 7.0 + seed) * 0.6 + noise(dir * 17.0 + seed + r * 2.0) * 0.4;
  iris *= 0.6 + 0.8 * fib;
#endif
  // A pale ring round the pupil, a dark limbal ring at the edge, the pupil.
  iris += vec3(0.16, 0.17, 0.19) * bump(r - pupilR - 0.1, 0.08);
  iris *= 1.0 - 0.85 * smoothstep(0.75, 1.0, r);
  iris = mix(iris, vec3(0.01, 0.004, 0.0), 1.0 - smoothstep(pupilR - ra, pupilR + ra, r));
  // It glows, so the lid's shadow only half dims it. Under the bloom
  // threshold (post.js, 1.8).
  iris *= 1.05 * mix(0.45, 1.0, smoothstep(0.0, 0.06, underLid));
  vec3 col = mix(ball, iris, irisMask);

  // Wet: a sharp highlight from the lamp above, a faint second one, and a
  // shine along the lower lid. They stay put as the eye turns under them.
  float wet = 1.0 - smoothstep(0.01, 0.02, length(q - vec2(-0.016, 0.02)));
  wet += 0.5 * (1.0 - smoothstep(0.004, 0.01, length(q - vec2(0.03, -0.022))));
  wet += 0.3 * bump(m.y - yL - 0.01, 0.006) * (1.0 - u * u);
  col = mix(col, vec3(1.0, 0.96, 0.9) * 1.7, min(wet, 1.0));

  // The lids and the skin round them: dim, the heavy upper fold catching a
  // little light, a crease above it, the lash line along the upper lid
  // (heavier at the outer corner), a wet rim on the lower lid and a dark
  // bag under it. Round all that a deep socket: dark above the lid and
  // under the bag, darkest at the inner corner, with the brow ridge and
  // the cheek above and below it catching the lava lamp's purple.
  float above = m.y - yU;
  float below = yL - m.y;
  vec3 skin = vec3(0.11, 0.08, 0.085);
  skin *= 0.5 + 0.5 * smoothstep(0.0, 0.04, above) * (1.0 - smoothstep(0.04, 0.1, above));
  skin *= 1.0 - 0.7 * bump(above - 0.095, 0.014);
  skin = mix(skin, vec3(0.01, 0.006, 0.005), bump(max(above, 0.0), 0.013 + 0.01 * max(-u, 0.0)));
  skin = mix(skin, vec3(0.4, 0.15, 0.14), bump(below - 0.008, 0.006) * (1.0 - u * u));
  skin *= 1.0 - 0.55 * bump(below - 0.075, 0.025);
  skin *= 1.0 - 0.85 * bump(above - 0.15, 0.04) - 0.7 * bump(below - 0.125, 0.035);
  skin *= 1.0 - 0.6 * smoothstep(0.75, 1.15, u);
  skin += vec3(0.04, 0.024, 0.055) * (bump(above - 0.24, 0.07) + 0.6 * bump(below - 0.2, 0.06)) * (1.0 - 0.6 * u * u);
  skin = max(skin, vec3(0.0));
  float e = length(m / vec2(A * 1.45, B * 2.6 + 0.1));
  float skinMask = 1.0 - smoothstep(0.55, 1.0, e);

  return vec4(mix(skin * skinMask, col, inside), max(inside, skinMask));
}

void main() {
  vec2 p = (vUv - 0.5) * SIZE;
  // The dark the eyes sit in: a soft oval, darkest in the middle, tinted
  // purple, more so on the lava lamp's side.
  float dark = uDark * 0.95 * (1.0 - smoothstep(0.1, 1.0, length(p / (SIZE * 0.5))));
  vec3 tint = mix(vec3(0.008, 0.003, 0.016), vec3(0.028, 0.007, 0.05), smoothstep(-1.2, 1.4, p.x));
  vec4 eyes = (eye(p, vec2(-APART, 0.0), 1.0, uGaze.xy, 0.42, 0.0) + eye(p, vec2(APART, 0.0), -1.0, uGaze.zw, 1.0, 7.3)) * uGlow;
  // Premultiplied: the dark under, the eyes over it.
  gl_FragColor = vec4(eyes.rgb + tint * dark * (1.0 - eyes.a), eyes.a + dark * (1.0 - eyes.a));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// The direction from `from` to `to`, its x and y, into `out`.
const toward = (out, from, to, tmp) => {
  tmp.subVectors(to, from).normalize();
  return out.set(tmp.x, tmp.y);
};

// cheap: the low haunt tier's shader, without veins or fibres.
export function bindEyes(room, { phone = null, camera = null, cheap = false } = {}) {
  const position = new THREE.Vector3(X, Y, Z);
  const uniforms = {
    uGlow: { value: 0 },
    uOpen: { value: 0 },
    uDark: { value: 0 },
    uGaze: { value: new THREE.Vector4() },
    uPupil: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader,
    defines: cheap ? { CHEAP: '' } : {},
    transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(WIDTH, HEIGHT), material);
  mesh.name = 'haunt-eyes';
  mesh.position.copy(position);
  mesh.renderOrder = 2;
  mesh.visible = false;
  room.add(mesh);

  // Each eye's centre, and the scratch the gaze is worked out in, made once.
  const centres = [new THREE.Vector3(X - EYE.apart, Y, Z), new THREE.Vector3(X + EYE.apart, Y, Z)];
  const target = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const phoneDir = new THREE.Vector2();
  const playerDir = new THREE.Vector2();
  const out = new THREE.Vector2();
  // Where one eye looks for a pose's look value (0 away, 1 the phone, 2 the
  // player), plus the twitch's jerk.
  function gaze(centre, s, jx, jy) {
    if (phone) toward(phoneDir, centre, phone.getWorldPosition(target), tmp);
    else phoneDir.set(-0.45, -0.55);
    if (camera) toward(playerDir, centre, camera.getWorldPosition(target), tmp);
    else playerDir.set(-0.1, 0.15);
    if (s <= 1) out.copy(AWAY).lerp(phoneDir, s);
    else out.copy(phoneDir).lerp(playerDir, Math.min(1, s - 1));
    out.x += jx;
    out.y += jy;
    if (out.length() > MAX_GAZE) out.setLength(MAX_GAZE);
    return out;
  }

  return {
    anchor: { center: position.clone(), radius: 0.9 },
    apply({ opacity, open, dark, look = 2, lag = look, jx = 0, jy = 0, pupil = 1 }) {
      uniforms.uGlow.value = opacity;
      uniforms.uOpen.value = open;
      uniforms.uDark.value = dark;
      uniforms.uPupil.value = pupil;
      mesh.visible = opacity > 0.001 || dark > 0.001;
      if (!mesh.visible) return;
      const left = gaze(centres[0], look, jx, jy);
      uniforms.uGaze.value.x = left.x;
      uniforms.uGaze.value.y = left.y;
      const right = gaze(centres[1], lag, jx, jy);
      uniforms.uGaze.value.z = right.x;
      uniforms.uGaze.value.w = right.y;
    },
    rest() {
      mesh.visible = false;
    },
  };
}
