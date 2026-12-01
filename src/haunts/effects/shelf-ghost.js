import { EASE } from '../../motion/easing.js';

// 4. The shelf ghost turns its head. As a dialog closes (a rejection,
// Scared), the ghost figurine on the shelves turns 25° toward the camera,
// while the eye is still on the dial, and stays turned until the visit ends.

const DEG = Math.PI / 180;
export const GHOST_TURN = 25 * DEG;
const TURN = 900;
const CREAK = 'amb/old_house_wood_creaks';

export const shelfGhost = {
  id: 'shelf-ghost',
  // Fired by a closing dialog, not by idle time, and seen when the player
  // looks back, so it needs no view check.
  trigger: 'dialog-close',
  states: ['PHONE_READY'],
  tiers: ['high', 'low'],
  // The turn is a lasting change: an interrupt stops it where it is and
  // nothing turns back until the visit ends.
  lasting: true,
  plan({ gentle, reduced }) {
    // Gentle: no sound. Reduced motion: no turn; it is already turned.
    const cues = gentle ? [] : [{ at: 0, id: CREAK }];
    if (reduced) return { variant: 'cut', duration: 1, peak: 1, cues };
    return { variant: 'turn', duration: TURN, peak: TURN, cues };
  },
  // angle: the head's turn toward the camera, radians.
  pose(t, plan) {
    const turned = plan.variant === 'cut' ? 1 : EASE.inOut(Math.min(1, Math.max(0, t / TURN)));
    return { angle: GHOST_TURN * turned };
  },
};
