// Opens the gift dialog from the title card, never twice at once. Both
// pages that show the card (the room's scene and the 2D fallback) use it. It
// sends nothing to the experience and touches neither the call nor the sound.
// A mount that throws frees the card and is reported like board.js reports.
import { mountGiftFlow } from '../share/gift-flow.js';

const defaultReport = (err) => (globalThis.reportError ? globalThis.reportError(err) : console.error(err));

// `focusBack()` runs when the dialog has closed: focus returns to the gift button.
export function createGiftOpener({ reduced, focusBack, mount = mountGiftFlow, report = defaultReport, href = () => globalThis.location.href }) {
  let open = false;
  return function onGift() {
    if (open) return;
    open = true;
    try {
      mount({
        href: href(),
        preference: { reduced: reduced() },
        onClose() {
          open = false;
          focusBack();
        },
      });
    } catch (err) {
      open = false;
      report(err);
    }
  };
}
