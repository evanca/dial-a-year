// The tunnel's DOM: Skip Travel (always shown, focused from the start),
// the whisper's line and the polite live region. textContent only.
export const COPY = Object.freeze({
  BTN_TUNNEL_01: 'Skip Travel',
  TXT_TUNNEL_SR_01: (year) => `Travelling to ${year}.`,
});

// How a whisper line appears letter by letter, like a riddle: each letter
// fades in from a glow at `at` ms, one `step` after the last, over the first
// REVEAL_SHARE of its hold, never faster than STEP_MIN or slower than
// STEP_MAX. Every fourth letter (from the second) flickers in before it
// settles; Gentle (`flicker: false`) has none. Spaces are gaps. Pure.
export const REVEAL_SHARE = 0.45;
export const STEP_MIN = 35;
export const STEP_MAX = 110;
export function revealPlan(text, duration, { flicker = true } = {}) {
  const count = [...text].filter((ch) => ch.trim()).length;
  const step = Math.round(Math.min(STEP_MAX, Math.max(STEP_MIN, (REVEAL_SHARE * duration) / Math.max(1, count))));
  let n = 0;
  const letters = [...text].map((ch) => {
    if (!ch.trim()) return { ch, space: true };
    const i = n++;
    return { ch, at: i * step, flicker: flicker && i % 4 === 1 };
  });
  return { step, letters };
}

// The whispers have no voice (2026-11-23): each place's line shows in the
// tunnel whatever the caption and sound settings, and the live region reads
// it once (the letters on screen are aria-hidden, so a screen reader never
// spells them). Full motion: the riddle reveal above, then the line fades
// out. `reduced()`: the whole line with a plain fade (tunnel.css).
// `gentle()`: the reveal without flickering letters.
export function createCaptions({ root, reduced = () => false, gentle = () => false }) {
  const box = root.querySelector('.tn-caption');
  const line = box.querySelector('.tn-caption__line');
  const live = root.querySelector('.tn-live');
  const doc = line.ownerDocument ?? globalThis.document;
  line.setAttribute?.('aria-hidden', 'true');
  let timer = 0;
  function letters(text, duration) {
    const { letters: plan } = revealPlan(text, duration, { flicker: !gentle() });
    line.replaceChildren(...plan.map(({ ch, space, at, flicker }) => {
      if (space) return doc.createTextNode(ch);
      const span = doc.createElement('span');
      span.className = flicker ? 'tn-l tn-l--flicker' : 'tn-l';
      span.style.setProperty('--at', `${at}ms`);
      span.textContent = ch;
      return span;
    }));
  }
  return {
    show(id, text, duration) {
      clearTimeout(timer);
      const moves = !reduced();
      if (moves) letters(text, duration);
      else line.textContent = text;
      box.dataset.cue = id;
      box.classList.toggle('tn-caption--moves', moves);
      box.style?.setProperty('--tn-hold', `${duration}ms`);
      // Hidden for one style pass, so the fade starts again for each line.
      box.hidden = true;
      void box.offsetWidth;
      box.hidden = false;
      if (live) live.textContent = text;
      timer = setTimeout(() => (box.hidden = true), duration);
    },
    clear() {
      clearTimeout(timer);
      box.hidden = true;
    },
  };
}

// After the one press the button is aria-disabled, not disabled, so focus
// stays on it through the black beat instead of dropping to <body>. Escape
// presses it, unless a dialog (Settings) has the key; it is taken in the
// capture phase so the room's own Escape never sees it.
export function setupSkip({ root, onSkip, win = globalThis }) {
  const button = root.querySelector('.tn-skip');
  button.textContent = COPY.BTN_TUNNEL_01;
  button.hidden = false;
  const press = () => {
    if (onSkip()) button.setAttribute('aria-disabled', 'true');
  };
  button.addEventListener('click', press);
  const onKey = (e) => {
    if (e.key !== 'Escape' || e.repeat || e.target?.closest?.('dialog')) return;
    e.preventDefault?.();
    e.stopPropagation?.();
    press();
  };
  win.addEventListener('keydown', onKey, true);
  return {
    button,
    focus: () => button.focus({ preventScroll: true }),
    dispose: () => win.removeEventListener('keydown', onKey, true),
  };
}

export function announce(root, text) {
  const live = root.querySelector('.tn-live');
  live.textContent = text;
}
