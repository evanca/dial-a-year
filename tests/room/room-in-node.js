// The app's room, built in Node for draw-call counts: `three` resolves
// to the vendored build as the page's import map has it, and painted
// textures get a canvas whose 2D context accepts every call and draws
// nothing (only the meshes matter here, not the pixels).
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

const ROOT = new URL('../../', import.meta.url);
const THREE_URL = new URL('vendor/three/build/three.module.js', ROOT).href;
const ADDONS = new URL('vendor/three/examples/jsm/', ROOT).href;

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return { url: THREE_URL, shortCircuit: true };
    if (specifier.startsWith('three/addons/')) {
      return { url: new URL(specifier.slice('three/addons/'.length), ADDONS).href, shortCircuit: true };
    }
    return next(specifier, context);
  },
});

const inert = () => new Proxy(function () {}, {
  get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : key === 'then' ? undefined : inert()),
  apply: () => inert(),
  set: () => true,
});
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => inert() }) };

const src = (path) => import(pathToFileURL(new URL(`src/scene/${path}`, ROOT).pathname).href);

const THREE = await import(THREE_URL);
const { configureTextures } = await src('textures/canvas.js');
const { createMaterials } = await src('materials.js');
const { buildRoom } = await src('room/room.js');
const { buildPhone } = await src('phone/phone.js');
const { addLights } = await src('lights.js');
const { createHauntBindings } = await src('haunts/bindings.js');
const { createFlashLight } = await src('flash-light.js');

// The room, phone and lights for a tier, with the haunt bindings and the
// flash channel bound as main.js binds them.
export function buildScene(tier) {
  configureTextures({ scale: tier.textureScale, anisotropy: tier.anisotropy });
  const scene = new THREE.Scene();
  const materials = createMaterials(null);
  const room = buildRoom(materials, tier);
  const phone = buildPhone(materials);
  scene.add(room, phone);
  const lights = addLights(scene, room, tier);
  const camera = new THREE.PerspectiveCamera(40, 16 / 10, 0.1, 100);
  const restLevels = { lamp: lights.lamp.intensity, fill: lights.ambient.intensity };
  const haunts = createHauntBindings({ room, phone, lights, camera, canvas: { clientWidth: 1280 }, restLevels });
  const flashLight = createFlashLight({ lights, sky: room.userData.sky, glass: room.userData.glass });
  return { scene, haunts, flashLight, room, phone, lights, camera, restLevels, THREE };
}

// The app's own modules, for tests that bind more of the scene.
export const sceneModule = src;

const drawn = (o) => {
  for (let n = o; n; n = n.parent) if (!n.visible) return false;
  return o.isMesh || o.isPoints || o.isLine || o.isSprite;
};

// Draw calls before frustum culling: one per visible mesh (one per group
// for a multi-material mesh) in the scene pass, and every shadow caster
// again into each shadow map (six for a point light) when shadows redraw.
// Transparent DoubleSide materials are counted twice: Three.js renders them
// in two passes (back faces first, then front faces) for correct depth sorting.
export function countDrawCalls(scene) {
  let main = 0;
  let casters = 0;
  let shadowMaps = 0;
  scene.traverse((o) => {
    if (o.isLight && o.castShadow && o.visible) shadowMaps += o.isPointLight ? 6 : 1;
    if (!drawn(o)) return;
    const groups = Array.isArray(o.material) ? o.geometry.groups.length : 1;
    const passes = !Array.isArray(o.material) && o.material.transparent && o.material.side === THREE.DoubleSide ? 2 : 1;
    main += groups * passes;
    if (o.isMesh && o.castShadow) casters += groups * passes;
  });
  return { main, casters, shadowMaps, shadow: casters * shadowMaps };
}
