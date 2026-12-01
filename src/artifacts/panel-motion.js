// The panel's open and close. The dialog fades
// with its backdrop; the objects pin-drop in CSS on their own. Pure, so the
// layout rule and the timings are unit-tested.

// Width ≤ 600: phone (the dialog scrolls). Height < 500: landscape phone.
// Otherwise: desk (hero left, collage right).
export function layoutFor(width, height) {
  if (width <= 600) return 'phone';
  if (height < 500) return 'landscape';
  return 'desk';
}

export const TIMING = {
  motion: { open: { duration: 240, ease: 'out' }, close: { duration: 160, ease: 'inOut' } },
  reduced: { open: { duration: 150, ease: 'out' }, close: { duration: 120, ease: 'inOut' } },
};

export const timingFor = (reduced) => (reduced ? TIMING.reduced : TIMING.motion);

// CSS easings for the fades (the motion presets `out` and `inOut`).
export const EASE = { out: 'cubic-bezier(0.33, 1, 0.68, 1)', inOut: 'cubic-bezier(0.37, 0, 0.63, 1)' };
