// Open and close of the S08 dialogs. The
// whole dialog, veil included, fades; the objects arrive in CSS on their own.
// Pure, so the timings are unit-tested.
import { EASE } from '../artifacts/panel-motion.js';

export { EASE };

export const TIMING = {
  motion: { open: { duration: 240, ease: 'out' }, close: { duration: 160, ease: 'inOut' } },
  reduced: { open: { duration: 150, ease: 'out' }, close: { duration: 120, ease: 'inOut' } },
};

export const timingFor = (reduced) => (reduced ? TIMING.reduced : TIMING.motion);
