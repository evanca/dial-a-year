import { COOLDOWN_MS, itemById } from './catalog.js';
import { ITEM_REACTIONS } from './reactions.js';

// The idle room at the phone: S03's PHONE_READY, or ENTRY on a review link
// that skips the dare (`dare` false). The call (S04–S05), the tunnel (S06),
// the board (S07), the exit and every dialog state are not.
export function isRoomIdle(state, { dare = true } = {}) {
  return state === 'PHONE_READY' || (!dare && state === 'ENTRY');
}

// Items react only in the idle room, in the room view, with the camera
// still, no year reaction playing and no dialog open.
export function itemsOn({ idle, view, moving = false, busy = false, dialog = false }) {
  return Boolean(idle) && view === 'room' && !moving && !busy && !dialog;
}

// The rules every item reaction obeys, apart from the scene. Pure:
// time comes from `clock`, and the page says when items may react.
//
//   enabled()     true while the room waits at the phone, in the room view,
//                 with no camera move or year reaction running. False during
//                 the call, the tunnel and the board, so items are off there.
//   play(r)       starts reaction `r` on the scene's player and returns the
//                 variant it chose (reduced, gentle or the reaction itself)
//   announce(s)   says `s` once in the live region (textContent only)
//   cue(id)       plays a sound cue from the registry (mute and intensity
//                 are the director's)
//
// activate(id) returns { played: true, id, calm } or { played: false, id,
// reason } with reason 'unknown', 'off' or 'cooldown'. A refused click does
// nothing at all: no sound, no announcement.
export function createItemControl({ clock, enabled, play, announce = () => {}, cue = () => {}, cooldownMs = COOLDOWN_MS }) {
  const startedAt = new Map();

  function cooling(id, now) {
    return startedAt.has(id) && now - startedAt.get(id) < cooldownMs;
  }

  return {
    cooldownMs,
    // True when `id` would react now.
    ready(id) {
      return Boolean(itemById(id)) && enabled() && !cooling(id, clock());
    },
    activate(id) {
      const item = itemById(id);
      if (!item) return { played: false, id, reason: 'unknown' };
      if (!enabled()) return { played: false, id, reason: 'off' };
      const now = clock();
      if (cooling(id, now)) return { played: false, id, reason: 'cooldown' };
      startedAt.set(id, now);
      const reaction = ITEM_REACTIONS[id];
      const chosen = play(reaction);
      const calm = chosen !== reaction;
      for (const { id: cueId } of chosen.cues ?? []) cue(cueId);
      announce(calm ? item.calm : item.say);
      return { played: true, id, calm };
    },
  };
}
