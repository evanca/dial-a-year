// The 12-slip message picker shared by the postcard and the gift dialog:
// a fieldset of radio slips, so arrow keys work natively. None is
// picked at first. `selected()` is the picked id as a string, or null.
import { el } from '../ui/dom.js';
import { COPY } from './copy.js';
import { MESSAGES } from './messages.js';

export function messagePicker({ id, onChange = () => {} }) {
  const slips = [{ id: null, text: COPY.noMessage }, ...MESSAGES].map(({ id: value, text }) => {
    const radio = el('input', { type: 'radio', name: `${id}-msg`, value: String(value ?? ''), className: 'sd-msg-radio', checked: value === null });
    return el('label', { className: 'sd-msg-slip' }, radio, el('span', { text }));
  });
  const node = el('fieldset', { className: 'sd-msgs' }, el('legend', { className: 'sd-bday-label', text: COPY.messageLabel }), ...slips);
  const selected = () => slips.map((slip) => slip.children[0]).find((radio) => radio.checked)?.value || null;
  node.addEventListener('change', onChange);
  return { node, selected };
}
