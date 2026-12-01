// The optional name input shared by the postcard and the gift dialog.
// It keeps only the characters a link carries: letters, spaces,
// hyphens and apostrophes, up to NAME_MAX. The name is passed on, never kept.
import { el } from '../ui/dom.js';
import { NAME_MAX } from './birthday.js';
import { COPY } from './copy.js';

const NOT_NAME = /[^\p{L}\p{M}' \-’]/gu;

// { label, field }: the label text and the input. `onInput` runs after the
// filter has cleaned the value.
export function nameField({ id, describedBy, onInput = () => {} }) {
  const field = el('input', {
    type: 'text', id: `${id}-name`, className: 'sd-bday-name', maxLength: NAME_MAX,
    autocomplete: 'off', spellcheck: false, 'aria-describedby': describedBy,
  });
  const label = el('label', { className: 'sd-bday-label', for: field.id, text: COPY.nameLabel });
  field.addEventListener('input', () => {
    const kept = String(field.value ?? '').replace(NOT_NAME, '');
    if (kept !== field.value) field.value = kept;
    onInput();
  });
  return { label, field };
}
