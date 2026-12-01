// The 2D year panel: the
// typed field, open, on the fallback's dark. The room's description and the
// dead-line sentence come first, then the Operator line, the field and Call,
// the range hint and the status line.
//
// The dial session (src/dial/session.js) judges every entry on a dial with
// no wheel (keyed.js), so the rules, lines, holds and clears are the 3D
// dial's: a rejected year shows its Operator line and the range hint in the
// status for REACTION_MS; a malformed entry shows `Enter four digits.`,
// marks the field invalid and keeps focus there until the next keystroke.
// A valid year shows OP_VALID_01 and calls `onYear(year)`; the panel then
// takes no more entries until `show()` again.
//
// Accessibility: the field is labelled `Your year` and described by the
// dead-line sentence and the range hint. Operator cues go once into a
// hidden polite live region; the visible line is not live. The status line
// is `role="status"`. Text goes in through textContent only.
import { el } from '../ui/dom.js';
import { createDialSession, REACTION_MS } from '../dial/index.js';
import { createKeyedMechanism } from '../dial/keyed.js';
import { COPY as ENTRY } from '../entrance/copy.js';
import { COPY } from './copy.js';

// The Operator's greeting stays this long, as at the 3D dial.
export const GREETING_MS = 4500;

const defaultTimers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) };

export function yearForm({ lines, onYear, timers = defaultTimers }) {
  const line = el('p', { className: 'fb-line', hidden: true });
  const live = el('p', { className: 'visually-hidden', 'aria-live': 'polite' });
  const input = el('input', {
    id: 'fb-year', className: 'fb-input', inputMode: 'numeric', autocomplete: 'off', maxLength: 4, placeholder: '1985',
    'aria-describedby': 'fb-dead fb-range',
  });
  const call = el('button', { type: 'submit', className: 'chip fb-call', text: COPY.BTN_DIAL_04 });
  const range = el('p', { id: 'fb-range', className: 'fb-range', text: lines.TXT_RANGE_01 });
  const status = el('p', { className: 'fb-status', role: 'status' });
  const form = el('form', { className: 'fb-form', noValidate: true },
    line,
    el('label', { className: 'fb-label', for: 'fb-year', text: COPY.TXT_DIAL_01 }),
    el('div', { className: 'fb-row' }, input, call),
    range,
    status);
  const node = el('section', { className: 'fb-panel', 'aria-label': COPY.TXT_DIAL_01, hidden: true },
    el('p', { className: 'fb-room', text: ENTRY.TXT_ROOM_01 }),
    el('p', { className: 'fb-dead', id: 'fb-dead', text: COPY.TXT_WEBGL_01 }),
    form,
    live);

  let busy = false;
  let lineTimer = null;
  let statusTimer = null;

  function say(text, holdMs) {
    timers.clear(lineTimer);
    line.textContent = text;
    line.hidden = false;
    live.textContent = text;
    lineTimer = holdMs ? timers.set(() => (line.hidden = true), holdMs) : null;
  }

  function showStatus(cue) {
    timers.clear(statusTimer);
    statusTimer = null;
    status.textContent = cue ? lines[cue] : '';
    range.hidden = Boolean(cue);
    if (cue === 'TXT_INPUT_01') input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  let session = null;
  session = createDialSession({
    mechanism: createKeyedMechanism({ onDigit: (d) => session.digit(d) }),
    timers,
    view: {
      line(cue) {
        if (cue) say(lines[cue]);
        else {
          timers.clear(lineTimer);
          line.hidden = true;
        }
      },
      status: showStatus,
      buffer() {},
      result(result) {
        if (result.kind !== 'valid') return;
        busy = true;
        input.readOnly = true;
        call.setAttribute('aria-disabled', 'true');
        onYear(result.year);
      },
    },
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (busy) return;
    const result = session.typed(input.value.trim());
    // The dial session never clears a malformed entry's status by itself.
    if (result.kind === 'malformed') statusTimer = timers.set(() => showStatus(null), REACTION_MS);
    if (result.kind !== 'valid') input.focus();
  });
  // A keystroke after a malformed entry clears its message, so a second bad
  // submit is announced again.
  input.addEventListener('input', () => {
    if (input.getAttribute('aria-invalid') === 'true') showStatus(null);
  });

  return {
    node,
    input,
    // Arrival at the 2D phone: an empty field (or `prefill`, a shared year),
    // the greeting, focus in the field.
    show({ prefill = '' } = {}) {
      busy = false;
      input.readOnly = false;
      call.removeAttribute('aria-disabled');
      session.hangUp();
      showStatus(null);
      input.value = String(prefill);
      node.hidden = false;
      session.setActive(true);
      say(COPY.OP_DIAL_01, GREETING_MS);
      input.focus();
    },
    hide() {
      session.setActive(false);
      timers.clear(lineTimer);
      timers.clear(statusTimer);
      node.hidden = true;
    },
  };
}
