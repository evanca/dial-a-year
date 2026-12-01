import * as THREE from 'three';

// Review only (?perf): draws the phone alone, each part in one flat colour
// on black, straight to the canvas, to compare with a
// hand-traced reference silhouette.
// The next normal frame paints the scene back.
const PART_COLORS = { body: 0xff0000, handset: 0x00ff00, cradle: 0x0000ff, cord: 0xffff00 };

export function renderPhoneMask({ renderer, scene, camera, phone }) {
  const flat = Object.fromEntries(
    Object.entries(PART_COLORS).map(([part, color]) => [part, new THREE.MeshBasicMaterial({ color })]),
  );
  const hidden = scene.children.filter((o) => o !== phone && o.visible);
  const swapped = [];
  phone.traverse((o) => {
    if (!o.isMesh) return;
    swapped.push([o, o.material]);
    o.material = flat[o.userData.part] ?? flat.body;
  });
  const saved = { background: scene.background, fog: scene.fog, toneMapping: renderer.toneMapping };
  hidden.forEach((o) => (o.visible = false));
  scene.background = new THREE.Color(0x000000);
  scene.fog = null;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setRenderTarget(null);
  renderer.render(scene, camera);

  hidden.forEach((o) => (o.visible = true));
  swapped.forEach(([o, material]) => (o.material = material));
  Object.assign(scene, { background: saved.background, fog: saved.fog });
  renderer.toneMapping = saved.toneMapping;
  Object.values(flat).forEach((m) => m.dispose());
}
