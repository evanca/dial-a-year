// The gift dialog's fields (spec birthday-gift): a required
// birth date, an optional name and an optional fixed-list message, with the
// privacy line. DOM calls only. There is no tick box and no way to skip the
// date. `onChange({ birthDate, name, messageId })` runs on every change;
// birthDate is the checked date or null while it is empty or wrong, and the
// values are passed on and nowhere kept.
import { el } from '../ui/dom.js';
import { BIRTH_MAX_YEAR, BIRTH_MIN_YEAR, checkBirthDate } from './date.js';
import { COPY } from './copy.js';
import { messagePicker } from './message-picker.js';
import { nameField } from './name-field.js';

const ERRORS = {
  TXT_ENTRY_07: COPY.giftDateEmpty,
  TXT_ENTRY_08: COPY.giftDateUnreal,
  TXT_ENTRY_09: COPY.giftDateRange,
};

export function giftFormControls({ id, onChange = () => {} }) {
  const date = el('input', {
    type: 'date', id: `${id}-date`, className: 'sd-gift-date',
    min: `${BIRTH_MIN_YEAR}-01-01`, max: `${BIRTH_MAX_YEAR}-12-31`,
    'aria-describedby': `${id}-date-error ${id}-privacy`,
  });
  const error = el('p', { id: `${id}-date-error`, className: 'sd-error', role: 'alert' });
  const { label: nameLabel, field: name } = nameField({ id, describedBy: `${id}-privacy`, onInput: () => changed() });
  const { node: picker, selected: messageId } = messagePicker({ id, onChange: () => changed() });
  const node = el('div', { className: 'sd-gift' },
    el('label', { className: 'sd-bday-label', for: date.id, text: COPY.giftDateLabel }),
    date,
    error,
    nameLabel,
    name,
    el('p', { id: `${id}-privacy`, className: 'sd-privacy', text: COPY.giftPrivacy }),
    picker);

  let birthDate = null;
  const changed = () => onChange({ birthDate, name: name.value, messageId: messageId() });
  // Chrome fires `input` on each year digit once day and month are filled
  // (0001, 0019, 0198, 1985), so a wrong date is announced only on change or
  // blur, never while typing. `input` clears a showing error and keeps the
  // link in step: it is withheld until the date is valid.
  let touched = false;
  const checkDate = (announce) => {
    const result = checkBirthDate(date.value, { badInput: Boolean(date.validity?.badInput) });
    birthDate = result in ERRORS ? null : result;
    if (birthDate) error.textContent = '';
    else if (announce && touched) error.textContent = ERRORS[result];
    changed();
  };
  date.addEventListener('input', () => { touched = true; checkDate(false); });
  date.addEventListener('change', () => { touched = true; checkDate(true); });
  date.addEventListener('blur', () => checkDate(true));
  return { node, date, name, error, picker };
}
