import { wideGrinTexture } from '../props/pumpkin.js';

// Scene bindings for the room items that glow: the desk pumpkin, the
// lava lamp, the TV and the shelf candle. Each returns channel setters
// (channels.js in src/reactions/items/).
//
// The glow sync (lights.js) sets each glowing material's strength from its
// entry's `base` on every drawn frame, so a reaction scales `base`: the
// idle flicker, the dial glow and lights-out still multiply on top, and at
// rest (1) nothing differs from before.
export function glowScale(room, materials) {
  const entries = room.userData.glow.filter((g) => materials.includes(g.material));
  const bases = entries.map((g) => g.base);
  return (v) => entries.forEach((g, i) => (g.base = bases[i] * v));
}

export function bindGlow(room, haunts) {
  const { pumpkin, lava, drift, tv, shelfCandle } = room.userData.items;
  const { time } = room.userData.ambient;

  // The wider grin is the same face, so its glow follows the same channel.
  const skin = pumpkin[0];
  const face = skin.emissiveMap;
  const grin = wideGrinTexture();

  // Freezing holds the wax clock where it is; thawing makes the wax clock
  // run that much behind the room's, so the wax carries on from where it
  // stood (lava-drift.js).
  let frozen = false;
  const freeze = (on) => {
    if (on === frozen) return;
    frozen = on;
    if (on) drift.held.value = time.value - drift.lag.value;
    else drift.lag.value = time.value - drift.held.value;
    drift.frozen.value = on ? 1 : 0;
  };

  // The shape in the static is the TV haunt's creature, held still
  // with its hand on the glass: uniforms in the screen's shader, no extra
  // draw call.
  const silhouette = haunts?.get('tv-silhouette');

  return {
    pumpkinGlow: glowScale(room, pumpkin),
    pumpkinGrin: (v) => (skin.emissiveMap = v >= 0.5 ? grin : face),
    lavaFreeze: (v) => freeze(v >= 0.5),
    lavaSink: (v) => (drift.sink.value = v),
    lavaGlow: glowScale(room, lava),
    tvGlow: glowScale(room, tv),
    tvShape: (v) => (v > 0 ? silhouette?.apply({ mask: v }) : silhouette?.rest()),
    shelfGlow: glowScale(room, shelfCandle),
  };
}
