// The pins on the board: only the topics that
// have data, in SLOTS order, placed in the seats for their count (seats.js).
// A pin that arrives is inserted before the next one already up, and one
// that leaves is taken out, so the others never leave the DOM (focus and
// selection stay). Focus inside a leaving pin goes to `fallback`.
import { placePins } from './seats.js';

export function createPinList({ container, pins, fallback }) {
  const up = new Set();

  function remove(pin) {
    const focused = pin.li.contains(globalThis.document?.activeElement);
    pin.li.remove();
    up.delete(pin);
    if (focused) fallback?.focus?.();
  }

  function insert(pin, i) {
    const next = pins.slice(i + 1).find((p) => up.has(p));
    if (next) next.li.before(pin.li);
    else container.append(pin.li);
    up.add(pin);
  }

  return {
    has: (pin) => up.has(pin),
    // `present` is the set of pins that should be up. Returns the pins that
    // just arrived, for their pin drop.
    sync(present) {
      const leaving = pins.filter((p) => up.has(p) && !present.has(p));
      leaving.forEach(remove);
      const arrived = [];
      pins.forEach((pin, i) => {
        if (up.has(pin) || !present.has(pin)) return;
        insert(pin, i);
        arrived.push(pin);
      });
      if (leaving.length || arrived.length) placePins(pins.filter((p) => up.has(p)).map((p) => p.li));
      container.dataset.count = String(up.size);
      return arrived;
    },
  };
}
