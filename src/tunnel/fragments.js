// The fragment flight: N paper planes on the inside of
// the tunnel, kept to the sides so the year stays clear. Placement and pose
// are pure (flight.js), so ?t= frames match the live run; the clear zone
// (clear-zone.js) fades out any fragment that could touch the year's box.
import * as THREE from 'three';
import { seeded } from './art-kit.js';
import { paint } from './painters.js';
import { FRAGMENT_FRAG, FRAGMENT_VERT } from './fragment-shader.js';
import { fragmentAlpha, fragmentPose, placement, planeSize } from './flight.js';

export { SPAN } from './flight.js';

export function createFragments({ specs, images, year, count }) {
  const group = new THREE.Group();
  const items = specs.slice(0, count).map((spec, i) => {
    const rand = seeded(1009 * (i + 1) + year);
    const art = paint(spec, { year, rand, img: images.get(spec.src) ?? null });
    const texture = new THREE.CanvasTexture(art.canvas);
    texture.colorSpace = THREE.NoColorSpace;
    texture.anisotropy = 4;
    const place = placement(i, count, rand);
    const size = planeSize(place, art.aspect);
    const material = new THREE.ShaderMaterial({
      vertexShader: FRAGMENT_VERT,
      fragmentShader: FRAGMENT_FRAG,
      defines: { OCTAVES: 3 },
      uniforms: {
        uMap: { value: texture },
        uSeed: { value: i * 7.31 },
        uTear: { value: art.tear },
        uCutout: { value: art.cutout ? 1 : 0 },
        uCrumble: { value: 0 },
        uOpacity: { value: 1 },
        uAspect: { value: Math.min(art.aspect, 3.2) },
      },
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size.width, size.height), material);
    group.add(mesh);
    return { mesh, material, texture, place, size, spec };
  });

  return {
    group,
    items,
    // `f` is sequence.frameAt; `box` the year's screen box and `tanHalf`
    // the camera's, for the clear zone.
    update(f, { box, tanHalf }) {
      group.visible = f.fragments > 0;
      items.forEach(({ mesh, material, place, size }) => {
        const pose = fragmentPose(place, f);
        mesh.position.set(pose.x, pose.y, pose.z);
        mesh.rotation.set(pose.rx, pose.ry, pose.rz);
        material.uniforms.uCrumble.value = pose.crumble;
        material.uniforms.uOpacity.value = fragmentAlpha(pose, size, f.fragments, box, tanHalf);
      });
    },
    dispose() {
      for (const it of items) {
        it.texture.dispose();
        it.material.dispose();
        it.mesh.geometry.dispose();
      }
    },
  };
}
