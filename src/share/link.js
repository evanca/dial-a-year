// Share links: `/?year=YYYY` and how to copy one. Pure
// except copyText, which takes its clipboard and document as arguments.
import { sharedYear } from '../experience/machine.js';

// The year a search string names, or null unless the dial would accept it.
export function yearFromSearch(search) {
  return sharedYear(new URLSearchParams(search).get('year'));
}

// A birthday link's own params (birthday.js). They belong to its year. The
// birth date is the fragment's `born`.
const BIRTHDAY = ['for', 'msg', 'bday'];

// The same URL with `year` set, or removed when year is null. Other params
// (?view, review flags) and the rest of the hash are kept. The birthday
// params and `born` stay only while the year stays the same: dropping or
// changing the year drops them, so another year never wears the birthday and
// a bad link loses it.
export function urlWithYear(href, year) {
  const url = new URL(href);
  const same = year !== null && sharedYear(url.searchParams.get('year')) === year;
  if (!same) {
    BIRTHDAY.forEach((key) => url.searchParams.delete(key));
    const fragment = new URLSearchParams(url.hash.slice(1));
    if (fragment.has('born')) {
      fragment.delete('born');
      url.hash = fragment.toString();
    }
  }
  if (year === null) url.searchParams.delete('year');
  else url.searchParams.set('year', String(year));
  return url.href;
}

// The link a player sends: the site root and the year, nothing else
// (`/?year=YYYY`). The game is served at `/`.
export function canonicalLink(href, year) {
  const url = new URL('/', href);
  url.searchParams.set('year', String(year));
  return url.href;
}

// Copies text with the Clipboard API, or, where that is missing or refused
// (no secure context, no permission), by selecting a hidden field and
// running the copy command. Resolves { ok: false } when neither works, so
// the dialog can ask the player to copy the link by hand. Pass `field` to
// select a visible field instead: content behind a modal dialog is inert
// and cannot be selected.
export async function copyText(text, { clipboard = globalThis.navigator?.clipboard, document = globalThis.document, field } = {}) {
  try {
    if (clipboard?.writeText) {
      await clipboard.writeText(text);
      return { ok: true, via: 'clipboard' };
    }
  } catch {
    // fall through to the field
  }
  if (!document?.execCommand) return { ok: false };
  const target = field ?? hiddenField(document, text);
  target.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  if (!field) target.remove();
  return ok ? { ok: true, via: 'select' } : { ok: false };
}

function hiddenField(document, text) {
  const node = document.createElement('textarea');
  node.value = text;
  node.setAttribute('readonly', '');
  node.style.position = 'fixed';
  node.style.opacity = '0';
  document.body.append(node);
  return node;
}
