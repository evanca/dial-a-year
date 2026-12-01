import { WAX_VERTEX_COMMON, WAX_VERTEX, WAX_FRAGMENT_COMMON } from './lava-wax-glsl.js';

// The lava lamp's wax is painted by the glass's own fragment
// shader (lava-wax-glsl.js): a pool, round blobs that rise and sink on
// their own slow loops (17–31 s) and a wavy column that grows out of the
// pool and falls back. `time` is the idle-clock uniform. No geometry, no
// draw call of its own.
//
// The room item reaction freezes and sinks the wax through the
// uniforms returned in `glass.userData.drift`:
//   lag     seconds the wax's own clock runs behind `time` (0)
//   held    the wax clock while frozen; frozen 1 holds it there (0)
//   sink    0 … 1 every blob lowered onto the bottom of the glass (0)
// Unfreezing sets lag so the wax carries on from where it stood, never a jump.
//
// The lava face haunt (scene/haunts/bind-room.js) drives
// `glass.userData.face`:
//   stage     0 calm, 1…5 the atlas frames (sprite frames 3 to 7), 6 calm
//   strength  0 … 1 how far the face shows
//   atlas     the frames' texture, or null: the shader then draws its own face
//
// Call on the built lamp, placed in the room, before it is merged.
export function driftWax(lava, time) {
  const glass = lava.userData.glow[0].material;
  const drift = { lag: { value: 0 }, held: { value: 0 }, frozen: { value: 0 }, sink: { value: 0 } };
  const face = { stage: { value: 0 }, strength: { value: 0 }, atlas: { value: null }, atlasOn: { value: 0 } };
  const origin = { value: lava.position.clone() };
  glass.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTime: time,
      uWaxLag: drift.lag,
      uWaxHeld: drift.held,
      uWaxFrozen: drift.frozen,
      uWaxSink: drift.sink,
      uLampOrigin: origin,
      uFaceStage: face.stage,
      uFaceStrength: face.strength,
      uFaceAtlas: face.atlas,
      uFaceAtlasOn: face.atlasOn,
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${WAX_VERTEX_COMMON}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${WAX_VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${WAX_FRAGMENT_COMMON}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= lavaPaint();')
      // The lamp's own light sits just in front of the glass: keep only a
      // faint glint of the room's light, or it washes the liquid pale.
      .replace('#include <opaque_fragment>', 'outgoingLight = totalEmissiveRadiance + 0.15 * (outgoingLight - totalEmissiveRadiance);\ndiffuseColor.a = lavaEdge();\n#include <opaque_fragment>');
  };
  glass.customProgramCacheKey = () => 'lava-wax';
  glass.userData.drift = drift;
  glass.userData.face = face;
  return glass;
}
