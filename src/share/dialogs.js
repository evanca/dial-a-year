// The three S08 dialogs:
// the shared-link entry, the bad-link landing,
// and the invitation (share) prompt. Each is a native modal <dialog> built
// with DOM calls only, so the year and the link are always text. Escape is
// routed to the given back handler. `art` is the folder holding the dialog
// art; `preference` is the motion preference.
import { birthdayLink } from './birthday.js';
import { birthdayControls } from './birthday-form.js';
import { COPY } from './copy.js';
import { copyText } from './link.js';
import { interceptCard, invitation, postcard } from './objects.js';
import { onEscape, openShell, stampIn } from './shell.js';

export { COPY };

// Found from this module, so the page may sit at `/` or in its own folder.
const ART = new URL('../../app/main/share/', import.meta.url).href;

// `birthday` ({ name }, src/share/birthday.js) turns the invitation into
// the birthday one.
export function mountSharedEntry({ year, birthday = null, onEnter, onExplore, parent = document.body, preference, art = ART }) {
  const id = 'shared-entry';
  const { object, enter, explore } = invitation({ id, year, art, birthday });
  const { node, finish } = openShell({ id, kind: 'entry', object, parent, preference });
  enter.addEventListener('click', finish(onEnter));
  const leave = finish(onExplore);
  explore.addEventListener('click', leave);
  // There is nothing behind this dialog to go back to; Escape explores.
  onEscape(node, leave);
  // The card slides in from below: focusing must not scroll the dialog down to it.
  enter.focus({ preventScroll: true });
  return node;
}

export function mountBadLink({ onEnter, parent = document.body, preference, art = ART }) {
  const id = 'bad-link';
  const { object, enter } = interceptCard({ id, art });
  const { node, finish } = openShell({ id, kind: 'bad', object, parent, preference });
  const leave = finish(onEnter);
  enter.addEventListener('click', leave);
  onEscape(node, leave);
  enter.focus();
  return node;
}

// The Birthday tick box swaps `link` for its birthday link, and the
// field, Copy and Share… all follow it.
export function mountSharePrompt({ year, link, onClose, parent = document.body, navigator = globalThis.navigator, preference, art = ART }) {
  const id = 'share-prompt';
  // Share… only where the browser has the Web Share API.
  const canShare = typeof navigator?.share === 'function';
  let current = link;
  const bday = birthdayControls({ id, onChange: ({ on, name, messageId }) => show(on ? birthdayLink(link, year, name, messageId) : link) });
  const parts = postcard({ id, year, link, art, canShare, extra: bday.node });
  const { field, copy, share, close, statusText } = parts;
  const { node, reduced, finish } = openShell({ id, kind: 'invite', object: parts.object, parent, preference });
  function show(next) {
    if (next === current) return;
    current = next;
    field.value = next;
    statusText.textContent = '';
  }
  share?.addEventListener('click', () => navigator.share({ url: current }).catch(() => {}));
  copy.addEventListener('click', async () => {
    const { ok } = await copyText(current, { field, clipboard: navigator?.clipboard });
    statusText.textContent = ok ? COPY.copied : COPY.copyFailed;
    stampIn(statusText, reduced);
    if (!ok) field.select();
  });
  const leave = finish(onClose);
  close.addEventListener('click', leave);
  onEscape(node, leave);
  // Show the start of the link (the site), not its tail.
  field.setSelectionRange(0, 0);
  field.scrollLeft = 0;
  copy.focus();
  return node;
}
