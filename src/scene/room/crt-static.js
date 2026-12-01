import { staticTexture } from '../textures/props.js';

// The CRT's static moves: the screen's emissive map swaps between a
// few frames of the same painted noise (the tier's `staticFrames`). Every
// frame has the same noise and vignette, so the pattern moves while the
// screen's mean brightness stays put; its slow brightness flicker comes from
// the glow sync (CRT_FLICKER, under 3 Hz). Swapping a map is a uniform
// change: no shader, no recompile, no new draw call.
//
// `screen` is the screen material (crt.js); its own map is frame 0.

export function createCrtStatic(screen, count) {
  const frames = [screen.emissiveMap];
  // Its own seed, so painting extra frames never shifts the room's textures.
  let seed = 4242;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 1; i < count; i++) frames.push(staticTexture(random));
  return {
    count: frames.length,
    show(index) {
      const map = frames[index] ?? frames[0];
      if (screen.emissiveMap !== map) screen.emissiveMap = map;
    },
  };
}
