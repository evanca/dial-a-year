// The WebGL stage: one renderer, one camera, three layers (vortex, plate,
// fragments). `render(t)` draws the frame for scene time t; nothing here
// keeps time of its own. Full motion only: reduced motion never builds it
// (view.js). Throws if WebGL is unavailable (view.js falls back).
import * as THREE from 'three';
import { createVortex } from './vortex.js';
import { createFold } from './fold.js';
import { createFragments } from './fragments.js';
import { frameAt } from './sequence.js';
import { yearBox, yearScale } from './clear-zone.js';

export const FOV = 50;

export function createStage({ canvas, year, tier, plate, specs, images }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: tier.name !== 'low', powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0x000000, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 60);
  const vortex = createVortex({ year, octaves: tier.octaves });
  const plateTex = new THREE.Texture(plate);
  plateTex.colorSpace = THREE.NoColorSpace;
  plateTex.needsUpdate = true;
  const fold = createFold({ texture: plateTex, imageAspect: plate.width / plate.height });
  const fragments = createFragments({ specs, images, year, count: tier.fragments });
  scene.add(vortex.mesh, fold.group, fragments.group);
  const size = new THREE.Vector2();
  let current = tier;
  let forcedBlack = false;

  function resize() {
    const w = canvas.clientWidth || innerWidth;
    const h = canvas.clientHeight || innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, current.scale));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = FOV;
    camera.updateProjectionMatrix();
    fold.resize(camera.aspect, FOV);
  }
  resize();

  return {
    renderer,
    resize,
    // A lower tier: smaller buffer and fewer fragments now; the shader's
    // octave count is fixed per run (a recompile mid-flight would hitch).
    setTier(next) {
      current = next;
      fragments.items.forEach((it, i) => (it.mesh.visible = i < next.fragments));
      resize();
    },
    // Skip Travel: black from the next frame on, whatever t says.
    black() {
      forcedBlack = true;
    },
    // `held`: ms the tunnel has held for data (sequence.js frameAt).
    render(t, held = 0) {
      const f = frameAt(t, held);
      fold.update(f);
      // The black beat is a cut, never a fade through grey or a flash.
      if (f.black || forcedBlack) {
        renderer.clear();
        return;
      }
      const fov = FOV + f.fovBreath;
      if (camera.fov !== fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      renderer.getDrawingBufferSize(size);
      vortex.update(f, { width: size.x, height: size.y, fov, grain: Math.floor(f.t / 83) });
      fragments.update(f, {
        box: yearBox(yearScale(f, size.x, size.y)),
        tanHalf: Math.tan((fov / 2) * (Math.PI / 180)),
      });
      renderer.render(scene, camera);
    },
    dispose() {
      vortex.dispose();
      fold.dispose();
      fragments.dispose();
      plateTex.dispose();
      renderer.dispose();
    },
  };
}
