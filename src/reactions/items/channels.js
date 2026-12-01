// The channels the room items' reactions drive, with their rest
// values. Each belongs to one item, so two items reacting at once never
// share a channel. The scene binds them in
// src/scene/room/react/.
//
//   pumpkinGlow   the desk jack-o'-lantern's glow, a multiplier (1)
//   pumpkinGrin   0 its carved face, 1 the wider grin (0)
//   lavaFreeze    1 while the wax stands still (0)
//   lavaSink      0 drifting … 1 sunk to the bottom of the glass (0)
//   lavaGlow      the lava lamp's glow, a multiplier (1)
//   tvGlow        the TV screen's glow, a multiplier (1)
//   tvShape       0 … 1.15, the TV haunt's creature held still in
//                 the static, hand on the glass: dark inside, the static
//                 around it brighter and blue-white (0)
//   lampLevel     the hanging lamp's strength, a multiplier (1)
//   lampLean      0 … 1 the lamp's light sunk back and low, so the shadows
//                 of the desk props stretch toward the player (0)
//   roomShade     the room's fill light, a multiplier (1)
//   curtainTwitch the right curtain's bulge into the room, -1 … 1 (0)
//   handprint     0–1, the handprint fogged on the glass (0)
//   noteShiver    the pinned note's swing about its pin, radians (0)
//   noteBleed     0–1, how far the note's ink has run (0)
//   bookSlide     0 … 1 one book slid out of the shelf (0)
//   shelfGlow     the shelf candle's glow, a multiplier (1)
//   ghostTurn     0 facing the camera … 1 turned away toward the window (0)
//   ghostShade    the shelf ghost's colour, a multiplier (1)
//   candyRattle   the sweets in the bowl jostling, -1 … 1 (0)
//   candyRoll     0 … 1 one sweet's way off the bowl onto the desk; it drops
//                 back to 0 once the sweet has landed, and the sweet stays (0)
//   candyShade    the sweets' colour, a multiplier (1)
export const ITEM_CHANNELS = Object.freeze({
  pumpkinGlow: 1, pumpkinGrin: 0,
  lavaFreeze: 0, lavaSink: 0, lavaGlow: 1,
  tvGlow: 1, tvShape: 0,
  lampLevel: 1, lampLean: 0, roomShade: 1,
  curtainTwitch: 0, handprint: 0,
  noteShiver: 0, noteBleed: 0,
  bookSlide: 0, shelfGlow: 1,
  ghostTurn: 0, ghostShade: 1,
  candyRattle: 0, candyRoll: 0, candyShade: 1,
});

// Channels whose movement changes a shadow: the shadow maps redraw while
// they move (the note casts one; the lamp's light moves).
export const SHADOW_CHANNELS = Object.freeze(['noteShiver', 'lampLean']);
