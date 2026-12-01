import { ITEM_CHANNELS, SHADOW_CHANNELS } from '../../../reactions/items/channels.js';
import { bindGlow } from './bind-glow.js';
import { bindLamp } from './bind-lamp.js';
import { bindWall } from './bind-wall.js';
import { bindShelf } from './bind-shelf.js';
import { bindCandy } from './bind-candy.js';

// The room items' channels (src/reactions/items/channels.js) bound to the
// scene, as the reaction player wants them: { name: { rest, set(v) } }.
//
// A channel writes to the scene only when its value changes, so a channel
// at rest never touches the lights or materials that the year reactions and
// the haunts also drive. A moving channel that changes a shadow asks for the
// shadow maps to redraw (`onShadow`).
//
// `haunts` is the haunts' bindings (haunts/setup.js): the TV's shape and
// the window's handprint are theirs.
export function createItemChannels({ room, lights, camera, haunts, restLevels, onShadow = () => {}, random }) {
  const setters = {
    ...bindGlow(room, haunts),
    ...bindLamp(lights, restLevels),
    ...bindWall(room, haunts),
    ...bindShelf(room, camera, random),
    ...bindCandy(room),
  };
  return Object.fromEntries(Object.entries(ITEM_CHANNELS).map(([name, rest]) => {
    const set = setters[name];
    if (!set) throw new Error(`room items: no scene binding for channel "${name}"`);
    const shadow = SHADOW_CHANNELS.includes(name);
    let last = rest;
    return [name, {
      rest,
      set(v) {
        if (v === last) return;
        last = v;
        set(v);
        if (shadow) onShadow();
      },
    }];
  }));
}
