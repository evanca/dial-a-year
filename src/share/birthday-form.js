// The invitation postcard's birthday controls:
// a Birthday tick box, then, once it is
// ticked, an optional name field and the one-line privacy note. DOM calls
// only. The name field keeps only the characters a birthday link carries
// (birthday.js): letters, spaces, hyphens and apostrophes, up to NAME_MAX.
// The message picker is a group of radio slips, so arrow keys work
// natively; none is picked at first. `onChange({ on, name, messageId })` runs
// on every change; the name is passed on and nowhere kept.
import { el } from '../ui/dom.js';
import { COPY } from './copy.js';
import { messagePicker } from './message-picker.js';
import { nameField } from './name-field.js';

export function birthdayControls({ id, onChange = () => {} }) {
  const check = el('input', { type: 'checkbox', id: `${id}-bday`, className: 'sd-bday-check' });
  const { label: nameLabel, field: name } = nameField({ id, describedBy: `${id}-privacy`, onInput: () => changed() });
  const { node: picker, selected: messageId } = messagePicker({ id, onChange: () => changed() });
  const more = el('div', { className: 'sd-bday-more', hidden: true },
    nameLabel,
    name,
    el('p', { id: `${id}-privacy`, className: 'sd-privacy', text: COPY.privacy }),
    picker);
  const node = el('div', { className: 'sd-bday' },
    el('label', { className: 'sd-bday-toggle', for: check.id }, check, el('span', { text: COPY.birthday })),
    more);

  const changed = () => onChange({ on: Boolean(check.checked), name: check.checked ? name.value : '', messageId: check.checked ? messageId() : null });
  check.addEventListener('change', () => {
    more.hidden = !check.checked;
    changed();
  });
  return { node, check, name, picker };
}
