import { createFlashChannel } from '../lightning/channel.js';
import { windowLook } from '../lightning/window-look.js';

// The room's one flash channel (src/lightning/channel.js) bound to the
// `flash` light through the window and to the visible window: the sky behind
// the glass and the rain glass. Both the year reactions and the ambient
// lightning write to the channel; the brighter wins. `window(v)` is the
// window reaction channel: the sky and glass follow it as the violet window
// light does, so lights-out really ends at 15%. The flare is window-heavy
// (window-look.js); the light into the room stays low.
const FLASH_STRENGTH = 2.5;

// How the flash is shared out per screen shape, so every frame stays under
// the 10% frame rise (src/reactions/brightness.js FRAME_RISE_LIMIT, never
// raised). `window` scales the flash on the sky and glass, `room` the light
// into the room. A wide screen shows a small window over a dim room, so the
// window takes more; a portrait phone shows a big window and a big lit
// desk, so both take less. Measured in Chrome at the single strike's peak
// (0.13), frame mean rest to peak: laptop 1280×800 +8.3%, phone 390×844
// +8.9% (src/reactions/brightness.js). The laptop stays lower so the
// future-year strike, which rides the same channel higher, fits too.
export const FLASH_FIT = Object.freeze({
  wide: Object.freeze({ window: 0.85, room: 1 }),
  tall: Object.freeze({ window: 0.6, room: 0.2 }),
});

// The flare is a pale, colder white on the blue picture (rgb gains on the
// flash part only), so it reads as lightning rather than a brighter blue.
const FLARE_TINT = Object.freeze([1.12, 1.04, 0.86]);

export function createFlashLight({ lights, sky, glass }) {
  let level = 1;
  let channel = null;
  let fit = FLASH_FIT.wide;
  const draw = () => {
    const rest = windowLook(level, 0);
    const look = windowLook(level, channel.level * fit.window);
    const flare = look - rest;
    sky.material.color.setRGB(rest + flare * FLARE_TINT[0], rest + flare * FLARE_TINT[1], rest + flare * FLARE_TINT[2]);
    glass.material.uniforms.uLevel.value = look;
    lights.flash.intensity = FLASH_STRENGTH * fit.room * channel.level;
  };
  channel = createFlashChannel(draw);
  return {
    set: (source, v) => channel.set(source, v),
    get level() {
      return channel.level;
    },
    window(v) {
      level = v;
      draw();
    },
    // The screen's width / height; portrait takes the tall share.
    fit(aspect) {
      fit = aspect < 1 ? FLASH_FIT.tall : FLASH_FIT.wide;
      draw();
    },
  };
}
