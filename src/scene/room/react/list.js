import { el } from '../../../ui/dom.js';
import { ITEMS } from '../../../reactions/items/catalog.js';

// The keyboard route to the room items: a list of buttons, one per
// item, right after the view toggle in the tab order. It stays out of
// sight until focus enters it (room-items.css), so pointer and touch
// players see the room only; keyboard players see every item by name.
// Text goes in through textContent only.
//
// show(on) hides the whole list while items are off (the dial view, the
// call, the tunnel, the board).
export function mountItemList({ after, onActivate }) {
  const list = el('ul', { className: 'room-items-list' });
  for (const { id, name } of ITEMS) {
    const button = el('button', { type: 'button', className: 'room-item', text: name });
    button.dataset.item = id;
    button.addEventListener('click', () => onActivate(id));
    list.append(el('li', {}, button));
  }
  const nav = el('nav', { className: 'room-items', 'aria-label': 'Things in the room', hidden: true }, list);
  after.after(nav);
  return {
    node: nav,
    show(on) {
      nav.hidden = !on;
    },
  };
}
