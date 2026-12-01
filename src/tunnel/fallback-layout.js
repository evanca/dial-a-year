// Where the DOM fallback pins its six papers, keeping
// the clear zone around the year and the controls (the top bar
// and the caption, fallback-zones.js) at every screen size. Pure, in CSS
// pixels: the year's box from its font size, then each paper's slot, moved
// off the controls and narrowed (or dropped) until its rotated bounds clear
// every zone.
import { controlZones } from './fallback-zones.js';

// [x, y, rotation°]; x < 0.5 anchors the paper's left edge, else its right.
const SLOTS = [
  [0.05, 0.08, -7], [0.95, 0.07, 5], [0.04, 0.64, 4], [0.96, 0.62, -5], [0.06, 0.36, 9], [0.94, 0.34, -9],
];
const GAP = 16;
const MIN_WIDTH = 56;

export const yearFont = (width) => Math.min(180, Math.max(72, 0.14 * width));

// Four lining figures in Cormorant Infant are about 2.1 em wide, 0.8 em
// tall; the box is a little larger so the ink never reaches its edge.
export function fallbackYearBox(width, height) {
  const font = yearFont(width);
  const hw = 1.15 * font + GAP;
  const hh = 0.5 * font + GAP;
  return { font, left: width / 2 - hw, right: width / 2 + hw, top: height / 2 - hh, bottom: height / 2 + hh };
}

// The axis-aligned bounds of a w×h paper turned by `rot` degrees.
export function rotatedBounds({ left, top, width, height, rot }) {
  const a = Math.abs((rot * Math.PI) / 180);
  const w = width * Math.cos(a) + height * Math.sin(a);
  const h = width * Math.sin(a) + height * Math.cos(a);
  const cx = left + width / 2;
  const cy = top + height / 2;
  return { left: cx - w / 2, right: cx + w / 2, top: cy - h / 2, bottom: cy + h / 2 };
}

export const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

function place([x, y, rot], width, aspect, size) {
  const left = x < 0.5 ? x * size.width : x * size.width - width;
  return { left, top: y * size.height, width, height: width / aspect, rot };
}

// Moves the paper down off a top zone, or up off a bottom one.
function settle(rect, zones) {
  for (const z of zones) {
    const b = rotatedBounds(rect);
    if (!z.push || !overlaps(b, z)) continue;
    rect = { ...rect, top: rect.top + (z.push === 'down' ? z.bottom - b.top : z.top - b.bottom) };
  }
  return rect;
}

function fit(slot, start, aspect, size, zones) {
  for (let w = start; w >= MIN_WIDTH; w -= 4) {
    const rect = settle(place(slot, w, aspect, size), zones);
    const b = rotatedBounds(rect);
    if (!zones.some((z) => overlaps(b, z))) return rect;
  }
  return null;
}

// `aspects` are the papers' width/height; `avoid` adds measured control
// rects (fallback-zones.js measuredZone). Returns one slot per paper, or
// null where no paper fits beside the year and the controls.
export function fallbackLayout({ width, height, aspects, avoid = [] }) {
  const zones = [fallbackYearBox(width, height), ...controlZones(width, height), ...avoid];
  const size = { width, height };
  return aspects.slice(0, SLOTS.length).map((aspect, i) => {
    const start = Math.min(220, Math.max(90, (aspect > 1.5 ? 0.2 : 0.12) * width));
    return fit(SLOTS[i], start, aspect, size, zones);
  });
}
