// The vortex pass as a mesh: a clip-space quad drawn first, behind the
// plate and the fragments, sharing the fragment camera's field of view.
import * as THREE from 'three';
import { VORTEX_FRAG, VORTEX_VERT } from './vortex-shader.js';
import { yearField } from './year-field.js';
import { yearScale } from './clear-zone.js';

export const WALL = 2.4;

export function createVortex({ year, octaves }) {
  const field = yearField(year);
  const uniforms = {
    uRes: { value: new THREE.Vector2(1, 1) },
    uTanHalf: { value: Math.tan((50 / 2) * (Math.PI / 180)) },
    uWall: { value: WALL },
    uTravel: { value: 0 },
    uSpin: { value: 0 },
    uTwist: { value: 0.32 },
    uIris: { value: 0 },
    uYear: { value: 0 },
    uYearScale: { value: 0.2 },
    uCollapse: { value: 0 },
    uGrain: { value: 0 },
    uBlack: { value: 0 },
    uAge: { value: Math.min(1, Math.max(0, (1990 - year) / 50)) },
    uYearTex: { value: field.texture },
    uYearAspect: { value: field.aspect },
  };
  const material = new THREE.ShaderMaterial({
    vertexShader: VORTEX_VERT,
    fragmentShader: VORTEX_FRAG,
    uniforms,
    defines: { OCTAVES: octaves },
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;

  return {
    mesh,
    uniforms,
    // `f` is sequence.frameAt; `fov` the camera's current field of view.
    update(f, { width, height, fov, grain }) {
      uniforms.uRes.value.set(width, height);
      uniforms.uTanHalf.value = Math.tan((fov / 2) * (Math.PI / 180));
      uniforms.uTravel.value = f.travel;
      uniforms.uSpin.value = f.spin;
      uniforms.uTwist.value = 0.32 + 0.5 * f.collapse;
      uniforms.uIris.value = f.iris;
      uniforms.uYear.value = f.year;
      // The same scale the fragments' clear zone reads (clear-zone.js).
      uniforms.uYearScale.value = yearScale(f, width, height);
      uniforms.uCollapse.value = f.collapse;
      uniforms.uGrain.value = grain;
      uniforms.uBlack.value = f.black;
    },
    dispose() {
      field.texture.dispose();
      material.dispose();
      mesh.geometry.dispose();
    },
  };
}
