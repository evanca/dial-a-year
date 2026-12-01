import * as THREE from 'three';
import { dustSprite } from '../textures/room.js';
import { rand, between } from '../textures/canvas.js';
import { LAMP } from './lamp.js';

// Dust hanging in the lamp's cone over the desk, drifting slowly on the idle
// clock (`time`, { value: seconds }). Each mote wanders a few centimetres on
// its own slow loop (periods of 6–25 s) in the vertex shader, so drift costs
// no CPU and no upload. `count` comes from the quality tier.
export function buildDust(count, time = { value: 0 }) {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const depth = rand();
    const spread = 0.4 + depth * 2.6;
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * spread;
    positions.set([LAMP.x + Math.cos(a) * r, LAMP.y - 0.4 - depth * 5, LAMP.z + Math.sin(a) * r * 0.8 + between(-0.2, 0.2)], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    map: dustSprite(),
    color: 0xffc890,
    size: 0.03,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', DRIFT);
  };
  material.customProgramCacheKey = () => 'dust-drift';
  // The motes move in the shader; never cull them on the still bounds.
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

// A per-mote phase from its rest position, then a slow wander on each axis
// and a gentle sink and rise.
const DRIFT = /* glsl */ `
  #include <begin_vertex>
  float h1 = fract(sin(dot(position.xz, vec2(12.9898, 78.233))) * 43758.5453);
  float h2 = fract(h1 * 7.13 + position.y);
  float tp = 6.2831853 * uTime;
  transformed.x += 0.09 * sin(tp * (0.04 + 0.06 * h1) + h1 * 6.28);
  transformed.y += 0.07 * sin(tp * (0.03 + 0.04 * h2) + h2 * 6.28);
  transformed.z += 0.06 * cos(tp * (0.05 + 0.05 * h2) + h1 * 3.0);
`;
