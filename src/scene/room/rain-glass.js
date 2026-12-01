import * as THREE from 'three';

// Rain running down the window glass: a shader, not particles.
// The painted rain texture stays as the residue (streaks, beads, mist) and
// drops run down over it along wavy paths, each column at its own speed,
// leaving a fading trail. `detail` comes from the quality tier: `full` draws
// two layers of drops (large slow ones and small quick ones), `simple` one.
// `time` is the shared idle-clock uniform ({ value: seconds }); a frozen
// clock (reduced motion) is a still frame with the drops where they were.

// [columns across the pane, slowest and fastest speed in m/s, head radius in m]
const LAYERS = {
  full: [[16, 0.07, 0.22, 0.022], [30, 0.12, 0.36, 0.012]],
  simple: [[16, 0.07, 0.22, 0.022]],
};

export function rainGlassMaterial({ map, time, width, height, detail = 'full', opacity = 0.7 }) {
  const layers = LAYERS[detail] ?? LAYERS.full;
  const calls = layers.map(([cols, slow, fast, r], i) => `d = max(d, drops(p, ${f(cols)}, ${f(slow)}, ${f(fast)}, ${f(r)}, ${f(i * 17.3)}));`);
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: map },
      uTime: time,
      uSize: { value: new THREE.Vector2(width, height) },
      uOpacity: { value: opacity },
      // The window's look (src/lightning/window-look.js): 1 at rest, down
      // with the window channel, up with lightning.
      uLevel: { value: 1 },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform float uTime;
      uniform vec2 uSize;
      uniform float uOpacity;
      uniform float uLevel;
      varying vec2 vUv;

      float hash(float n) {
        return fract(sin(n) * 43758.5453);
      }

      // One layer: a drop per column, running from above the pane to below
      // it, on and off at random each pass. Returns its coverage (0 … 1).
      float drops(vec2 p, float cols, float slow, float fast, float r, float seed) {
        float cw = uSize.x / cols;
        float i = floor(p.x / cw);
        float speed = mix(slow, fast, hash(i * 3.17 + seed));
        float range = uSize.y * 1.4;
        float travel = uTime * speed + hash(i + seed) * range;
        float pass = floor(travel / range);
        if (hash(i * 7.1 + pass * 13.7 + seed) < 0.45) return 0.0;
        float head = uSize.y * 1.15 - mod(travel, range);
        // The path wobbles a little, the same way every pass.
        float wobble = cw * 0.22 * sin(p.y * 6.0 + i * 2.3 + seed);
        float x = p.x - (i + 0.5) * cw - wobble;
        float body = smoothstep(r, r * 0.35, length(vec2(x, (p.y - head) * 0.75)));
        float above = p.y - head;
        float trailLength = mix(0.25, 0.7, hash(i * 5.3 + pass + seed));
        float trail = smoothstep(r * 0.35, 0.0, abs(x)) * step(0.0, above) * (1.0 - clamp(above / trailLength, 0.0, 1.0));
        return max(body, trail * 0.45);
      }

      void main() {
        vec4 residue = texture2D(map, vUv);
        vec2 p = vUv * uSize;
        float d = 0.0;
        ${calls.join('\n        ')}
        vec3 drop = vec3(0.7, 0.64, 1.0);
        float a = clamp(residue.a + d * 0.55, 0.0, 1.0);
        vec3 col = mix(residue.rgb, drop, d / max(a, 0.001) * 0.55);
        gl_FragColor = vec4(col * uLevel, a * uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

const f = (n) => Number(n).toFixed(4);
