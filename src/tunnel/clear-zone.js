// The clear zone around the centre year: no fragment may ever cover
// the numerals. Pure screen geometry, shared by the vortex (which draws the
// year) and the fragments (which fade out before they reach it), so the two
// can never disagree. Screen space `p` is the vortex shader's: centred, in
// units of the screen height.

// The year's glyph field is 1024×384 (year-field.js).
export const YEAR_ASPECT = 1024 / 384;
// Room left between a fragment's edge and the year's box before it shows
// at all, and the band over which it then fades in.
export const MARGIN = 0.02;
export const FADE = 0.05;

// The year's height on screen at frame `f` (vortex shader `uYearScale`).
// Portrait screens shrink it so it keeps clear of the side walls.
export function yearScale(f, width, height) {
  const fit = Math.min(1, Math.max(0.62, (width / height) * 1.35));
  return fit * 0.17 + 0.03 * Math.min(1, f.t / 9400) + 0.5 * f.collapse ** 2;
}

// The year's box: the whole glyph field, so the numerals' ragged halo is
// inside it too.
export function yearBox(scale, aspect = YEAR_ASPECT) {
  return { hw: 0.5 * scale * aspect, hh: 0.5 * scale };
}

// Where a point at camera-space (x, y, z) lands on screen; z < 0 is ahead.
export function project(x, y, z, tanHalf) {
  const k = 1 / (2 * Math.max(0.05, -z) * tanHalf);
  return { x: x * k, y: y * k, k };
}

// Distance from a screen point to the box (0 inside it).
export function boxDistance(px, py, box) {
  const dx = Math.max(0, Math.abs(px) - box.hw);
  const dy = Math.max(0, Math.abs(py) - box.hh);
  return Math.hypot(dx, dy);
}

// How far a fragment's whole screen footprint (its centre plus the radius
// of its plane, whatever its tumble) sits outside the year's box.
export function clearance({ x, y, z, radius }, box, tanHalf) {
  const p = project(x, y, z, tanHalf);
  return boxDistance(p.x, p.y, box) - radius * p.k;
}

// The fragment's opacity factor: 0 while any part of it could touch the
// year's box (plus the margin), easing to 1 as it moves clear.
export function clearAlpha(fragment, box, tanHalf) {
  const c = (clearance(fragment, box, tanHalf) - MARGIN) / FADE;
  const x = Math.min(1, Math.max(0, c));
  return x * x * (3 - 2 * x);
}
