import * as THREE from 'three';
import { WINDOW } from '../room/window.js';
import { WALL_Z } from '../room/shell.js';
import { handprintArt, ATLAS, HANDPRINT_TIPS } from './art-hands.js';

// The handprint haunt's scene binding. One plane the size of
// the window's glass, just outside it, so the rain on the glass runs over
// it and the glazing bars stand in front. One shader draws it all from one
// atlas (art-hands.js): the hooded figure behind, the pale hand pressed on
// the pane, the cold glow at its fingertips, the breath fogging round it,
// the drips, and the print it leaves. One draw call while it shows; nothing
// at rest.
//
// The pose (effects/handprint.js), each 0 … 1:
//   figure  the hooded figure, looming up behind the glass
//   press   the hand comes up out of the dark and flattens on the glass
//   drag    the fingers drag down the glass
//   away    the hand slides down and away
//   print   the fogged print left on the glass
//   glow    the fingertips' cold glow
//   drip    how far the drips have run
//   gain    the whole thing's strength (gentle, a fade, an interrupt)
// The window reaction (room/react/bind-wall.js) sends only `print`.

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const VIEW = (ATLAS.view / ATLAS.width).toFixed(4);

const fragmentShader = /* glsl */ `
  uniform sampler2D map;
  uniform vec2 uTips[5];
  uniform float uFigure;
  uniform float uPress;
  uniform float uDrag;
  uniform float uAway;
  uniform float uPrint;
  uniform float uGlow;
  uniform float uDrip;
  uniform float uGain;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
  }
  float inside(vec2 p) {
    return step(0.0, p.x) * step(p.x, 1.0) * step(0.0, p.y) * step(p.y, 1.0);
  }
  // The atlas's panels, each addressed in window UV.
  vec3 view(vec2 p, float bias) {
    vec3 c = texture2D(map, vec2(clamp(p.x, 0.002, 0.998) * ${VIEW}, p.y), bias).rgb;
    return pow(c, vec3(2.2));
  }
  float figureMask(vec2 p, float bias) {
    vec2 q = clamp(p, 0.004, 0.996);
    return texture2D(map, vec2(${VIEW} + q.x * (1.0 - ${VIEW}), 0.5 + q.y * 0.5), bias).r * inside(p);
  }
  float handMask(vec2 p, float bias) {
    vec2 q = clamp(p, 0.004, 0.996);
    return texture2D(map, vec2(${VIEW} + q.x * (1.0 - ${VIEW}), q.y * 0.5), bias).r * inside(p);
  }

  // How far the fingers have dragged down at this height: the tips most,
  // nothing below the knuckles.
  float dragAt(float y) {
    return uDrag * 0.03 * smoothstep(0.42, 0.6, y);
  }

  void main() {
    // The figure: it looms up a little as it comes, out of focus until near.
    vec2 c = vec2(0.72, 0.55);
    vec2 fp = c + (vUv - c) / (0.96 + 0.04 * uFigure);
    float fBlur = (1.0 - uFigure) * 2.5;
    float fig = figureMask(fp, fBlur) * uFigure;
    vec3 col = view(fp, fBlur) * 0.9 * fig;
    float a = fig;

    // The hand: blurred and dim out of the dark, sharp pressed flat; away,
    // it sinks and blurs again.
    vec2 slide = vec2(-0.01, -0.09) * uAway * uAway;
    vec2 hp = vUv - slide + vec2(0.0, dragAt(vUv.y + 0.03 * uDrag));
    float hBlur = (1.0 - uPress) * 3.0 + uAway * 2.5;
    float hand = handMask(hp, hBlur) * uPress * (1.0 - uAway);
    vec3 skin = view(hp, hBlur) * mix(0.55, 1.0, uPress);
    col = col * (1.0 - hand) + skin * hand;
    a = a + hand * (1.0 - a);

    // On the glass: the breath ring round the pressed hand, and the print,
    // the hand's shape where it pressed smeared down the drag, stippled.
    float grain = mix(0.5, 1.0, hash(floor(vUv * vec2(240.0, 350.0))));
    float halo = handMask(vUv, 3.5);
    float ring = max(halo - handMask(vUv, 0.0), 0.0) * 0.5 * uPress * (1.0 - uAway);
    float print = 0.0;
    for (int i = 0; i < 4; i++) {
      float k = float(i) / 3.0;
      print = max(print, handMask(vUv + vec2(0.0, dragAt(vUv.y + 0.03 * uDrag * k) * k), 1.0));
    }
    float f = clamp((ring + (print * 0.3 + halo * 0.1) * uPrint) * grain, 0.0, 1.0);
    col = col * (1.0 - f) + vec3(0.24, 0.27, 0.36) * f;
    a = a + f * (1.0 - a);

    // Drips run down from each fingertip; a cold glow round each tip.
    float drip = 0.0;
    float glow = 0.0;
    for (int i = 0; i < 5; i++) {
      vec2 tip = uTips[i] - vec2(0.0, dragAt(uTips[i].y));
      float seed = hash(vec2(float(i), 3.7));
      float len = uDrip * mix(0.06, 0.16, seed);
      float wob = 0.003 * sin(vUv.y * 90.0 + float(i) * 2.0);
      float dx = abs(vUv.x - tip.x - wob);
      float below = tip.y - vUv.y;
      float run = step(0.0, below) * step(below, len) * (1.0 - smoothstep(0.001, 0.005, dx)) * (1.0 - below / max(len, 0.001) * 0.5);
      float bead = 1.0 - smoothstep(0.003, 0.008, length(vec2(dx, (below - len) * 0.7)));
      drip = max(drip, max(run * 0.7, bead) * step(0.001, uDrip));
      vec2 d = (vUv - tip) * vec2(1.0, 0.68);
      float r = length(d);
      glow += exp(-r * r / 0.00035) + 0.35 * exp(-r * r / 0.002);
      // Sparkle: wet beads in a ring round the pad.
      glow += smoothstep(0.7, 1.0, hash(floor(vUv * vec2(260.0, 380.0)))) * (1.0 - smoothstep(0.003, 0.01, abs(r - 0.03))) * 0.8;
    }
    glow *= uGlow * uPress * (1.0 - uAway);
    float dr = drip * max(uPress * (1.0 - uAway), uPrint) * 0.75;
    col = col * (1.0 - dr) + vec3(0.42, 0.52, 0.7) * dr;
    a = a + dr * (1.0 - a);
    col += vec3(0.5, 0.72, 1.0) * glow * 0.5;
    gl_FragColor = vec4(col, a) * uGain;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function bindHandprint(room) {
  const { left, right, bottom, top } = WINDOW;
  const { texture, ready } = handprintArt();
  const uniforms = {
    map: { value: texture },
    uTips: { value: HANDPRINT_TIPS.map(([x, y]) => new THREE.Vector2(x, y)) },
    uFigure: { value: 0 },
    uPress: { value: 0 },
    uDrag: { value: 0 },
    uAway: { value: 0 },
    uPrint: { value: 0 },
    uGlow: { value: 0 },
    uDrip: { value: 0 },
    uGain: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    name: 'handprint', uniforms, vertexShader, fragmentShader, transparent: true, premultipliedAlpha: true, depthWrite: false,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(right - left, top - bottom), material);
  plane.position.set((left + right) / 2, (bottom + top) / 2, WALL_Z - 0.02);
  // Drawn before the glass (also transparent), so the rain runs over it.
  plane.renderOrder = -1;
  plane.visible = false;
  room.add(plane);
  // Shown only once the picture is in: a blank atlas would leave only the
  // glow. If it never loads, the haunt plays unseen.
  let loaded = false;
  let shows = false;
  ready.then((ok) => {
    loaded = ok;
    plane.visible = loaded && shows;
  });
  return {
    // In view: the glass's full width round its middle, where the hand and
    // the figure are; on a portrait phone the window's left edge is at the
    // frame's edge, so a larger sphere would never count as seen there.
    anchor: { center: plane.position.clone(), radius: 1.7 },
    ready,
    apply({ figure = 0, press = 0, drag = 0, away = 0, print = 0, glow = 0, drip = 0, gain = 1 }) {
      uniforms.uFigure.value = figure;
      uniforms.uPress.value = press;
      uniforms.uDrag.value = drag;
      uniforms.uAway.value = away;
      uniforms.uPrint.value = print;
      uniforms.uGlow.value = glow;
      uniforms.uDrip.value = drip;
      uniforms.uGain.value = gain;
      shows = gain > 0.001 && (figure > 0.001 || press * (1 - away) > 0.001 || print > 0.001);
      plane.visible = loaded && shows;
    },
    rest() {
      shows = false;
      plane.visible = false;
    },
  };
}
