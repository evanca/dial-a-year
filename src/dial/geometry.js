// Rotary dial geometry, in the dial's own plane: x right, y up, seen from the
// front, angles counter-clockwise from +x, lengths in scene units.
//
// Holes run counter-clockwise from 1 (upper right) to 0 (lower right). The
// finger stop sits in the gap between 0 and 1. Dialling turns the wheel
// clockwise until the chosen hole meets the stop, so 1 travels least and 0
// travels most, like a real phone.

const DEG = Math.PI / 180;

export const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
export const HOLE_RING_RADIUS = 0.305;
export const HOLE_RADIUS = 0.064;
export const STOP_ANGLE = -32 * DEG;
// One pulse per 30° of travel, like a real dial: boundaries sit at 19° + 30°·k,
// so digit n passes exactly n of them on its way back (0 counts as 10).
export const PULSE_ANGLE = 30 * DEG;
export const PULSE_OFFSET = 19 * DEG;

export function holeAngle(index) {
  return (32 + index * 30) * DEG;
}

// How far the wheel turns clockwise to bring this hole to the stop.
export function travelFor(index) {
  return holeAngle(index) - STOP_ANGLE;
}

// The hole nearest a point on a wheel turned clockwise by `rotation`, or -1.
// Touch targets are a little larger than the holes (fingers are big), so
// neighbouring targets meet and the nearest hole wins.
export function holeAt(x, y, rotation = 0, { slop = 1.35 } = {}) {
  const reach = HOLE_RADIUS * slop;
  let best = -1;
  let bestDistance = reach * reach;
  for (let i = 0; i < DIGITS.length; i++) {
    const a = holeAngle(i) - rotation;
    const dx = x - Math.cos(a) * HOLE_RING_RADIUS;
    const dy = y - Math.sin(a) * HOLE_RING_RADIUS;
    const distance = dx * dx + dy * dy;
    if (distance <= bestDistance) {
      best = i;
      bestDistance = distance;
    }
  }
  return best;
}

// Smallest signed difference a - b, wrapped to (-π, π].
export function angleDelta(a, b) {
  let d = (a - b) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}
