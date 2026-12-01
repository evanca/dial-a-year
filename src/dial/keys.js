// Where the number keys dial (WCAG 2.1.4): only with
// focus inside the dial panel, or on the page itself (nothing focused, as
// after a click on the room). With focus on any other control (Mute,
// Settings, Exit, Back to the room) its keys are its own, so a voice
// command or a stray key there never dials a year.
export function keysDial(target, panel, doc = globalThis.document) {
  if (!target || target === doc?.body || target === doc?.documentElement) return true;
  return Boolean(panel?.contains(target));
}
