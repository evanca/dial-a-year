// GPU cost of one frame, for the render budget: draw calls and triangles
// across every pass (shadow maps, scene, bloom, grade), and the memory held
// by textures and render targets. Exposed as window.__gpu with ?perf.
//
// Memory is estimated from sizes: 4 bytes per RGBA8 texel plus a third for
// mipmaps; render targets at their real type (half float = 8 bytes).

export function textureBytes(scene) {
  const seen = new Set();
  let bytes = 0;
  scene.traverse((o) => {
    const materials = o.material ? [].concat(o.material) : [];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (!value?.isTexture || value.isRenderTargetTexture) continue;
        const source = value.source;
        if (seen.has(source)) continue;
        seen.add(source);
        const image = source.data;
        if (!image?.width) continue;
        const mip = value.generateMipmaps ? 4 / 3 : 1;
        bytes += image.width * image.height * 4 * mip;
      }
    }
  });
  return bytes;
}

export function renderTargetBytes(targets) {
  let bytes = 0;
  for (const target of targets) {
    if (!target) continue;
    const texel = target.texture.type === 1016 /* HalfFloatType */ ? 8 : 4;
    bytes += target.width * target.height * (texel + (target.depthBuffer ? 4 : 0));
  }
  return bytes;
}

// Every render target the composer, bloom and shadows hold.
export function collectTargets(composer, lights) {
  const targets = [composer.renderTarget1, composer.renderTarget2];
  for (const pass of composer.passes) {
    if (pass.renderTargetsHorizontal) targets.push(...pass.renderTargetsHorizontal, ...pass.renderTargetsVertical);
    if (pass.renderTargetBright) targets.push(pass.renderTargetBright);
  }
  for (const light of Object.values(lights)) if (light?.shadow?.map) targets.push(light.shadow.map);
  return targets;
}

const MB = 1024 * 1024;

// `frame` counts drawn frames (a covered room draws none). `shadows` marks
// a frame that redrew the shadow maps; `lastShadowFrame` keeps the latest
// such frame (window.__gpuShadowFrame), since the frames after it draw
// only the still scene.
export function createGpuStats({ renderer, scene, composer, lights, tier }) {
  renderer.info.autoReset = false;
  let last = null;
  let lastShadowFrame = null;
  let frame = 0;
  let shadows = false;
  return {
    begin() {
      renderer.info.reset();
      const map = renderer.shadowMap;
      shadows = map.enabled && (map.autoUpdate || map.needsUpdate);
    },
    end() {
      const { calls, triangles } = renderer.info.render;
      frame += 1;
      last = {
        frame,
        shadows,
        tier: tier.name,
        pixelRatio: renderer.getPixelRatio(),
        drawCalls: calls,
        triangles,
        textures: renderer.info.memory.textures,
        geometries: renderer.info.memory.geometries,
        textureMB: +(textureBytes(scene) / MB).toFixed(1),
        renderTargetMB: +(renderTargetBytes(collectTargets(composer, lights)) / MB).toFixed(1),
      };
      if (shadows) lastShadowFrame = last;
    },
    get last() {
      return last;
    },
    get lastShadowFrame() {
      return lastShadowFrame;
    },
  };
}
