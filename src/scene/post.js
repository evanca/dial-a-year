import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Finish, applied after tone mapping:
// warm-to-violet split (shadows lean violet, lights lean amber, the cream
// phone never goes grey or green), a floor that keeps the darkest shadows
// at ≥ 2% luminance, a vignette of at most 25% and 2.5% film grain.
// The grain gets a new pattern 12 times a second of idle time (setGrain,
// from the idle room's clock), so it holds still under reduced motion.
const GRAIN_HZ = 12;
const FilmShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uGrainSeed: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uGrainSeed;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));

      vec3 shadowTint = vec3(0.86, 0.84, 1.12);
      vec3 lightTint = vec3(1.05, 0.99, 0.92);
      col *= mix(shadowTint, lightTint, smoothstep(0.05, 0.55, luma));
      // Violet-black floor instead of pure black.
      col = max(col, vec3(0.03, 0.022, 0.045));

      vec2 fromCentre = vUv - 0.5;
      float d = length(fromCentre * vec2(1.2, 1.0));
      col *= mix(0.75, 1.0, smoothstep(0.75, 0.3, d));

      float grain = hash(floor(vUv * uResolution) + uGrainSeed) - 0.5;
      col += grain * 0.025;

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
};

// Linear luminance a surface must pass to bloom. The lit cream phone peaks
// near 1.2, so only the emissive practicals (2.5+) clear it.
const BLOOM_THRESHOLD = 1.8;

// OutputPass tone-maps and converts to sRGB first; the film pass grades the
// display image last. Bloom (high tier only) sees the linear scene, so only
// the bulb, pumpkin faces, lava lamp and CRT pass its threshold.
export function createComposer(renderer, scene, camera, tier) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  if (tier.bloom) composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.6, 0.5, BLOOM_THRESHOLD));
  composer.addPass(new OutputPass());
  const film = new ShaderPass(FilmShader);
  composer.addPass(film);

  return {
    composer,
    setSize(width, height, pixelRatio) {
      composer.setPixelRatio(pixelRatio);
      composer.setSize(width, height);
      film.uniforms.uResolution.value.set(width * pixelRatio, height * pixelRatio);
    },
    // A pattern per 1/12 s step, offset by a whole number of pixels.
    setGrain(seconds) {
      film.uniforms.uGrainSeed.value = (Math.floor(seconds * GRAIN_HZ) * 37) % 1009;
    },
  };
}
