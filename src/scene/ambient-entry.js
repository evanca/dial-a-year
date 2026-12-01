import { createAmbient } from '../ambient/ambient.js';
import { createAmbientDriver } from '../ambient/driver.js';
import { createCrtStatic } from './room/crt-static.js';

// Binds the idle room (src/ambient/) to the scene: rain on the glass,
// dust drift, the lava lamp, the CRT's moving static, the film grain, and
// the lamp, pumpkin and CRT flicker (emissive only, no lights).
//
// Frames come at the tier's `ambientFps` while the room is in view and
// motion is full; none while the tab is hidden (the driver stops and the
// loop's clock stops), the room is covered, or motion is reduced (one still
// frame). The render calls update(now) before it draws.

export function setupAmbient({ room, tier, preference, loop, post, active }) {
  const { time, crt } = room.userData.ambient;
  const tv = createCrtStatic(crt, tier.staticFrames);
  const mode = () => (preference.reduced ? 'reduced' : 'standard');
  const ambient = createAmbient({ mode, staticFrames: tv.count });
  const driver = createAmbientDriver({
    fps: tier.ambientFps,
    request: loop.request,
    running: () => active() && mode() === 'standard',
  });
  // A switch to reduced motion settles on its still frame at once.
  preference.subscribe?.(() => loop.request());

  return {
    driver,
    // Advances the idle clock and sets the shaders; returns the flicker
    // multipliers for the glow sync.
    update(now) {
      const state = ambient.update(now);
      time.value = state.time;
      tv.show(state.staticFrame);
      post.setGrain(state.time);
      return state;
    },
  };
}
