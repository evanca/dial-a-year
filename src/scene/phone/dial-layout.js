// Shared dial geometry, so the painted numbers sit exactly under the finger holes.
// Holes run counter-clockwise from 1 (upper right) to 0 (lower right);
// the finger stop sits in the gap between 0 and 1.

// Where the dial sits on the phone body, and how far its face leans back.
// The camera frames itself along this axis so the dial faces the user.
export const DIAL_CENTER = { x: 0, y: 0.7, z: 0.77 };
export const DIAL_TILT = 0.52;

export const PLATE_RADIUS = 0.42;
export const CARD_RADIUS = 0.19;

// Hole positions and the finger stop come from the shared dial logic, so the
// drawn holes and the drag maths can never disagree.
export { DIGITS, HOLE_RING_RADIUS, HOLE_RADIUS, STOP_ANGLE, holeAngle } from '../../dial/index.js';
