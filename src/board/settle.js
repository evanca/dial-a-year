// Keeps the papers on the wide board from covering each other.
// A seat (seats.js) has room for its paper at its nominal size, but a
// paper's real height comes from its content and its tape and stamp hang
// past it: a tall photo (the 1984 Macintosh on "The World") runs down over
// the pin below and its title tape covers that pin's head. fit.js measures
// every paper where its seat puts it, with everything hanging from it, and
// settle() says how to move it.
//
// Each pair of papers that overlap is pulled apart along the shorter
// overlap. Down the board (one over the other):
//   1. the lower paper moves down, as far as the frame and whatever is
//      under it allow;
//   2. the upper paper is lifted, as far as the frame and whatever is above
//      it allow;
//   3. what still overlaps comes off the upper paper's photo (`trim`), never
//      more than its `trimmable` px;
//   4. then off the lower paper's photo, which moves down by as much.
// Across (side by side), the right paper moves right and then the left one
// left, as far as the frame and their neighbours allow.
// Papers that cannot move (the year card, the envelope) only block.
//
// Boxes are px, measured at the seats: { left, right, top, bottom,
// movable = true, trimmable = 0 }. The frame is { left, right, top, bottom }
// with the room to keep from it already taken off. Returns, per box,
// { dx, dy, trim }: px to move right and down (negative is left and up) and
// px to take off its photo. A paper is first brought inside the frame.

// Papers overlapping by no more than this, in px, either way, do not count:
// tilted corners and drop shadows touch on the composed board.
export const TOUCH = 6;
// Room left between two papers once they are pulled apart, in px.
export const GAP = 4;

const AXES = {
  y: { lo: 'top', hi: 'bottom', d: 'dy', across: 'x' },
  x: { lo: 'left', hi: 'right', d: 'dx', across: 'y' },
};

export function settle(boxes, frame, { gap = GAP, passes = 8 } = {}) {
  const out = boxes.map(() => ({ dx: 0, dy: 0, trim: 0 }));
  const all = boxes.map((_, i) => i);
  const movable = (i) => boxes[i].movable !== false;
  const lo = (i, axis) => boxes[i][AXES[axis].lo] + out[i][AXES[axis].d];
  const hi = (i, axis) => boxes[i][AXES[axis].hi] + out[i][AXES[axis].d] - (axis === 'y' ? out[i].trim : 0);
  // NaN (a box with no width) never overlaps.
  const overlap = (i, j, axis) => Math.min(hi(i, axis), hi(j, axis)) - Math.max(lo(i, axis), lo(j, axis)) || 0;
  const centre = (i, axis) => (lo(i, axis) + hi(i, axis)) / 2;
  const frameLo = (axis) => frame[AXES[axis].lo] ?? -Infinity;
  const frameHi = (axis) => frame[AXES[axis].hi] ?? Infinity;

  // Into the frame: off the far edge, never past the near one, and in from
  // the left edge (a paper's tilted top corner may stay at the top edge).
  for (const i of all.filter(movable)) {
    for (const axis of ['x', 'y']) {
      const over = hi(i, axis) - frameHi(axis);
      if (over > 0) out[i][AXES[axis].d] -= Math.min(over, Math.max(0, lo(i, axis) - frameLo(axis)));
    }
    if (lo(i, 'x') < frameLo('x')) out[i].dx += frameLo('x') - lo(i, 'x');
  }

  // How far `i` can move along `axis` (sign +1: down or right, -1: up or
  // left) before the frame or a paper in its way, other than `skip`.
  function room(i, axis, sign, skip) {
    let r = sign > 0 ? frameHi(axis) - hi(i, axis) : lo(i, axis) - frameLo(axis);
    for (const j of all) {
      if (j === i || j === skip || overlap(i, j, AXES[axis].across) <= TOUCH) continue;
      if (sign > 0 && centre(j, axis) > centre(i, axis)) r = Math.min(r, lo(j, axis) - gap - hi(i, axis));
      if (sign < 0 && centre(j, axis) < centre(i, axis)) r = Math.min(r, lo(i, axis) - gap - hi(j, axis));
    }
    return Number.isFinite(r) ? Math.max(0, r) : 0;
  }

  // Pulls `a` and `b` apart along `axis`; returns the px moved or trimmed.
  function part(a, b, axis) {
    const [first, second] = centre(a, axis) <= centre(b, axis) ? [a, b] : [b, a];
    const d = AXES[axis].d;
    let over = hi(first, axis) + gap - lo(second, axis);
    if (over <= 0) return 0;
    const start = over;
    if (movable(second)) {
      const by = Math.min(over, room(second, axis, 1, first));
      out[second][d] += by;
      over -= by;
    }
    if (over > 0 && movable(first)) {
      const by = Math.min(over, room(first, axis, -1, second));
      out[first][d] -= by;
      over -= by;
    }
    if (over > 0 && axis === 'y') {
      const by = Math.min(over, Math.max(0, (boxes[first].trimmable ?? 0) - out[first].trim));
      out[first].trim += by;
      over -= by;
    }
    // Still over: the lower paper gives up photo height too, which makes
    // room under it to move down.
    if (over > 0 && axis === 'y' && movable(second)) {
      const cut = Math.min(over, Math.max(0, (boxes[second].trimmable ?? 0) - out[second].trim));
      out[second].trim += cut;
      const by = Math.min(over, room(second, axis, 1, first));
      out[second].dy += by;
      over -= by;
    }
    return start - over;
  }

  for (let pass = 0; pass < passes; pass += 1) {
    let done = 0;
    for (const a of all) {
      for (const b of all.slice(a + 1)) {
        const ox = overlap(a, b, 'x');
        const oy = overlap(a, b, 'y');
        if (ox <= TOUCH || oy <= TOUCH) continue;
        const [axis, other] = ox < oy ? ['x', 'y'] : ['y', 'x'];
        done += part(a, b, axis);
        if (overlap(a, b, axis) > TOUCH) done += part(a, b, other);
      }
    }
    if (done < 0.5) break;
  }
  return out;
}
