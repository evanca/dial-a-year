// What the Recipient's invitation will look like. It is the real
// invitation() with the same { year, name, message }, so the words cannot
// drift. Enter and Explore are disabled: the preview does nothing. It imports
// nothing from the Day_Card or the year data.
import { el } from '../ui/dom.js';
import { COPY } from './copy.js';
import { invitation } from './objects.js';

export function giftPreview({ id, year, name, message, art }) {
  const { object, enter, explore } = invitation({ id, year, art, birthday: { name, message } });
  for (const b of [enter, explore]) {
    b.disabled = true;
    b.tabIndex = -1;
  }
  return { node: el('div', { className: 'gift-preview', 'aria-label': COPY.giftPreviewLabel }, ...object) };
}
