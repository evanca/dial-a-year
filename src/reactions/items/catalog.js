// The room's clickable items: what each is called and what the live
// region says when it reacts. Data only; the reactions themselves are in
// reactions.js and the scene binds them in src/scene/room/react/.
//
//   id     the item's name in code, in ?roomReact= and in the hit boxes
//   name   its accessible name (the keyboard list's button)
//   say    the announcement for the full reaction
//   calm   the announcement for the calm one (reduced motion, and Gentle
//          for the items whose full reaction flickers)
//
// Listed left to right as the room shows them, which is also the keyboard
// list's order.

export const ITEMS = Object.freeze([
  {
    id: 'window',
    name: 'Window',
    say: 'The curtain twitches, and the print of a large, bony hand fogs the glass.',
    calm: 'The print of a large, bony hand fogs the glass, then fades.',
  },
  {
    id: 'pumpkin',
    name: "Jack-o'-lantern",
    say: "The jack-o'-lantern flickers, grins wider, then goes dark.",
    calm: "The jack-o'-lantern's glow sinks to dark, then comes back.",
  },
  {
    id: 'ghost',
    name: 'Ghost figure',
    say: 'The little ghost on the shelf looks away, then snaps its head back to stare at you.',
    calm: 'The little ghost on the shelf falls into shadow.',
  },
  {
    id: 'books',
    name: 'Books',
    say: 'A book slides out of the shelf by itself, then back.',
    calm: 'The candle on the shelf gutters low.',
  },
  {
    id: 'lamp',
    name: 'Hanging lamp',
    say: 'The lamp flickers, and the shadows lean in.',
    calm: 'The lamp dims, and the room grows darker.',
  },
  {
    id: 'note',
    name: "Note: DON'T DO IT.",
    say: 'The note shivers on its pin, and its ink bleeds.',
    calm: "The note's ink bleeds.",
  },
  {
    id: 'candy',
    name: 'Candy bowl',
    say: 'The candy bowl rattles, and one sweet rolls off.',
    calm: 'The sweets in the bowl go dark.',
  },
  {
    id: 'lava',
    name: 'Lava lamp',
    say: 'The wax in the lava lamp freezes, then sinks.',
    calm: 'The lava lamp dims.',
  },
  {
    id: 'tv',
    name: 'TV',
    say: 'Static surges on the TV, and a shape shows for a blink.',
    calm: 'The TV dims, and a shape darkens the static.',
  },
].map((item) => Object.freeze(item)));

export const ITEM_IDS = Object.freeze(ITEMS.map((item) => item.id));

export const itemById = (id) => ITEMS.find((item) => item.id === id) ?? null;

// An item that has reacted waits this long, from the start of its reaction,
// before it reacts again; a click in that time does nothing at all. Longer
// than any reaction (1–3 s), so one never restarts itself.
export const COOLDOWN_MS = 4000;
