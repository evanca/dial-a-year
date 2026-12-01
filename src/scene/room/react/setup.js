import { createReactionPlayer } from '../../../motion/index.js';
import { createCuePlayer } from '../../../audio/cue-player.js';
import { ITEM_REACTIONS } from '../../../reactions/items/reactions.js';
import { ITEM_CUES } from '../../../reactions/items/sound-cues.js';
import { createItemControl, itemsOn } from '../../../reactions/items/control.js';
import { pickItem } from '../../../reactions/items/pick.js';
import { createAnnouncer } from '../../voice-ui.js';
import { createItemChannels } from './channels.js';
import { createHitBoxes } from './boxes.js';
import { mountItemList } from './list.js';
import { setupItemReview } from './review.js';

// The room items that react when clicked, tapped or chosen from the
// keyboard list. Rules and data: src/reactions/items/; the scene
// bindings are beside this file. The picking itself is the view input's
// (input.js), which asks pick() for the item under the pointer.
//
// Items are on only while the room waits at the phone (`roomIdle`), in the
// room view, with the camera still and no year reaction playing; never in
// the call, the tunnel or the board. When the room stops being idle, or
// the camera leaves for the dial, a running reaction eases back to rest.
//
// Returns { pick(ray, before), active(), activate(id), sync() }.
const AUDIO_ROOT = '../../public/assets/audio/';

export function setupRoomItems({
  room, lights, camera, canvas, renderer, loop, preference, intensity, director, experience, rig, reactions, haunts, restLevels, roomIdle, params, after,
}) {
  const channels = createItemChannels({
    room, lights, camera, haunts: haunts?.bindings, restLevels, onShadow: () => (renderer.shadowMap.needsUpdate = true),
  });
  const player = createReactionPlayer({ channels, preference, intensity });
  const cues = createCuePlayer({ director, root: AUDIO_ROOT, cues: ITEM_CUES });
  cues.preload();
  const announce = createAnnouncer();

  // A review preview holds the room still; any real reaction lets it go.
  let frozen = false;
  const animate = (now) => !frozen && player.update(now);

  const active = () => itemsOn({
    idle: roomIdle(), view: rig.view, moving: rig.moving, busy: reactions.busy, dialog: document.querySelector('dialog[open]') !== null,
  });
  const control = createItemControl({
    clock: loop.now,
    enabled: active,
    play(reaction) {
      frozen = false;
      const chosen = player.play(reaction, { now: loop.now() });
      loop.add(animate);
      return chosen;
    },
    announce,
    cue: (id) => cues.play(id),
  });

  const boxes = createHitBoxes(room);
  const list = mountItemList({ after, onActivate: (id) => activate(id) });
  let review = null;
  function activate(id) {
    const result = control.activate(id);
    if (review) review.last = result;
    return result;
  }

  // Everything eases back to rest from where it is.
  function settle() {
    if (!player.playing && !frozen) return;
    frozen = false;
    player.rest(undefined, { now: loop.now() });
    loop.add(animate);
  }

  function sync() {
    const on = roomIdle() && rig.view === 'room';
    list.show(on);
    if (!on) settle();
  }
  experience.subscribe(sync);
  sync();

  review = setupItemReview({
    params, camera, canvas, boxes, control: { activate },
    preview(id, ms) {
      const now = loop.now();
      player.reset();
      player.play(ITEM_REACTIONS[id], { now: now - ms });
      player.update(now);
      frozen = true;
      loop.request();
      return { id, ms };
    },
    reset() {
      frozen = false;
      player.reset();
      loop.request();
    },
  });

  return {
    // The item the ray enters first, if it is nearer than `before` (the
    // phone's distance along the ray), or null; null while items are off.
    pick: (ray, before) => (active() ? pickItem(ray, boxes(), { before }) : null),
    active,
    activate,
    sync,
  };
}
