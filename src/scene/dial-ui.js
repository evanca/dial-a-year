import { keysDial } from '../dial/keys.js';
import { LINES } from './lines.js';
import { createShowSignal } from './show-signal.js';

// The dial panel's DOM: it renders what the dial session says and turns
// clicks and keys into session calls. All timing and rules live in
// src/dial/session.js, except the Operator line's own show-and-fade below.

// How long the Operator's greeting stays before it fades, and the fade.
export const GREETING_MS = 4500;
const FADE_MS = 600;

export function createDialView(whisper, { preference } = {}) {
  const slots = [...document.querySelectorAll('#year-buffer span')];
  const status = document.getElementById('dial-status');
  const range = document.getElementById('year-range');
  const greeting = whisper.textContent;
  let fadeTimer = null;
  let hideTimer = null;

  // The line is spoken, not a title: it shows while it has something to
  // say, then fades and gives its row back to the panel.
  function say(text, holdMs) {
    clearTimeout(fadeTimer);
    clearTimeout(hideTimer);
    whisper.textContent = text;
    whisper.hidden = false;
    whisper.classList.remove('is-faded');
    if (holdMs) fadeTimer = setTimeout(fade, holdMs);
  }

  function fade() {
    clearTimeout(fadeTimer);
    whisper.classList.add('is-faded');
    hideTimer = setTimeout(() => (whisper.hidden = true), preference?.reduced ? 0 : FADE_MS);
  }

  return {
    // The camera reached the dial: the Operator greets once per arrival.
    arrive() {
      say(greeting, GREETING_MS);
    },
    leave() {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
      whisper.hidden = true;
    },
    // A reaction's line stays until the session clears it, then fades.
    // `text`: the take's words (src/audio/takes.js), else the slot's own.
    line(cue, text = LINES[cue]) {
      if (cue) say(text);
      else if (!whisper.hidden) fade();
    },
    // The status line replaces the always-visible range hint while it shows,
    // so the same sentence never appears twice.
    status(cue) {
      status.textContent = cue ? LINES[cue] : '';
      range.hidden = Boolean(cue);
    },
    buffer(digits) {
      slots.forEach((slot, i) => (slot.textContent = digits[i] ?? ''));
    },
    result() {},
  };
}

export function setupDialPanel({ session }) {
  const panel = document.getElementById('dial-panel');
  const typeToggle = document.getElementById('type-toggle');
  const typeForm = document.getElementById('type-form');
  const typeInput = document.getElementById('type-input');
  let active = false;
  const shown = createShowSignal(!panel.hidden);

  function setTyping(open, { returnFocus = true } = {}) {
    typeForm.hidden = !open;
    typeToggle.setAttribute('aria-expanded', String(open));
    if (open) {
      typeInput.value = session.digits;
      typeInput.focus();
    } else if (returnFocus && panel.contains(document.activeElement)) {
      typeToggle.focus();
    }
  }

  document.getElementById('dial-delete').addEventListener('click', () => session.backspace());
  document.getElementById('dial-clear').addEventListener('click', () => session.hangUp());
  typeToggle.addEventListener('click', () => setTyping(typeForm.hidden));
  typeForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (session.typed(typeInput.value.trim()).kind === 'malformed') typeInput.focus();
  });
  // Escape closes the field without leaving the dial view.
  typeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      setTyping(false);
    }
  });

  // Number keys dial without opening the field, with focus in
  // the panel or on the page itself, never on another control (keys.js).
  window.addEventListener('keydown', (e) => {
    if (!active || !keysDial(e.target, panel) || e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^\d$/.test(e.key)) {
      e.preventDefault();
      session.key(e.key);
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      session.backspace();
    } else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
      if (session.enter()) e.preventDefault();
    }
  });

  return {
    // Shown only while the camera is at the dial.
    setActive(next) {
      active = next;
      // Focus never drops to <body> when the panel hides.
      if (!next && panel.contains(document.activeElement)) document.getElementById('view-toggle').focus();
      panel.hidden = !next;
      document.body.classList.toggle('at-dial', next);
      if (!next && !typeForm.hidden) setTyping(false, { returnFocus: false });
      session.setActive(next);
      shown.set(next);
    },
    // Runs fn once the panel is shown: now, or when the camera arrives.
    // Returns a cancel; dropWait() drops whatever is waiting.
    whenShown: (fn) => shown.when(fn),
    dropWait: () => shown.drop(),
  };
}
