// Keeps every pin inside the frame and every line inside its paper.
//
// - Text: a paper's width comes from its slot, and a long word ("Frankenstein"
//   on a narrow 1943 ticket) can be wider than the paper, whose mask or
//   edge would then cut it mid-word. Each line (a face's `p`) wider than its
//   box is set smaller, just enough to fit, never under MIN_TEXT_SCALE of its
//   own size; a line that still does not fit then hyphenates. Every layout.
// - Place (wide board only): a seat (seats.js) is the paper's top-left
//   corner, but a paper's height comes from its content, and its tilt, the
//   tape and the horror stamp hang past it. Each pin is measured at its seat
//   with what hangs from it, and settle.js moves it just enough to stay
//   inside the cork's edges (lifted off the bottom, never above the top,
//   pushed in from the left or right) and off every other paper, the year
//   card and the envelope included: the paper under a tall one moves down,
//   the tall one is lifted, and last its photo gives up some height (never
//   more than MAX_TRIM of it). The tall and phone layouts flow in a grid.
//
// It runs after the pins fill in, and whenever one changes size, the fonts
// arrive or the window resizes.

import { settle } from './settle.js';

// Room kept between a pin (with its tape) and the frame, in px.
export const MARGIN = 8;
// A line is never set smaller than this share of its own size.
export const MIN_TEXT_SCALE = 0.6;

// The font size (px) that fits a line `content` px wide into `box` px from
// `size`: unchanged when it fits, else smaller in proportion (in quarter
// pixels), never under `base * MIN_TEXT_SCALE`.
export function fittedSize(size, content, box, base = size) {
  if (!(size > 0) || !(box > 0) || !(content > box + 0.5)) return size;
  return Math.max(base * MIN_TEXT_SCALE, Math.floor(size * (box / content) * 4) / 4);
}

// What a pin's box is measured with: the slot's own box does not grow with
// its tilted paper, the prints peeking out of a pile, or what hangs from it.
const HANGING = '.paper, .stack__under, .tag, .horror-stamp';
// A tight seat takes at most this share off a photo's height.
export const MAX_TRIM = 0.4;

// The box a pin and everything hanging from it take up.
function extentOf(li) {
  let { left, right, top, bottom } = li.getBoundingClientRect();
  for (const part of li.querySelectorAll(HANGING)) {
    const r = part.getBoundingClientRect();
    left = Math.min(left, r.left);
    right = Math.max(right, r.right);
    top = Math.min(top, r.top ?? top);
    bottom = Math.max(bottom, r.bottom);
  }
  return { left, right, top, bottom };
}

// The photo on a pin's face whose height can give: the face's own paper
// (not a print peeking out under a pile) when the paper has no fixed
// aspect of its own (a VHS box keeps its shape, so its poster cannot help).
function photoOf(li, win) {
  const paper = li.querySelector?.('.paper[id]');
  const box = paper?.querySelector('[class*="__photo"]');
  if (!box?.style || win.getComputedStyle(paper).aspectRatio !== 'auto') return null;
  return box;
}

function untrim(li) {
  const box = li.querySelector?.('[data-trim]');
  if (!box) return;
  box.style.removeProperty('height');
  box.style.removeProperty('aspect-ratio');
  delete box.dataset.trim;
}

function trim(box, px) {
  const height = box.getBoundingClientRect().height;
  box.dataset.trim = String(px);
  box.style.setProperty('aspect-ratio', 'auto');
  box.style.setProperty('height', `${Math.round(height - px)}px`);
}

const overflows = (line) => line.scrollWidth > line.clientWidth + 0.5;

// Sets each overflowing line of a pin's face smaller (fittedSize), measured
// from the stylesheet's size each time, so a wider paper gets it back.
export function fitText(li, win = globalThis) {
  for (const line of li.querySelectorAll('.paper p')) {
    if (typeof line.scrollWidth !== 'number' || !line.style || !line.classList) continue;
    line.style.removeProperty('font-size');
    line.classList.remove('is-squeezed');
    if (!(line.clientWidth > 0)) continue;
    // A clamped line cut off by its last row (wider text spacing, a longer
    // title) is set smaller too, so the whole text shows (WCAG 1.4.12).
    if (!overflows(line)) {
      const cut = () => line.clientHeight > 0 && line.scrollHeight > line.clientHeight + 1;
      if (!/clamp/.test(line.className ?? '') || !cut()) continue;
      const own = parseFloat(win.getComputedStyle(line).fontSize);
      let px = own;
      // Half a pixel at a time: rows rewrap, so height is not in proportion.
      while (cut() && px > own * MIN_TEXT_SCALE) {
        px = Math.max(own * MIN_TEXT_SCALE, px - 0.5);
        line.style.setProperty('font-size', `${px}px`);
      }
      // Too long even at the floor (a long event caption): it keeps its own
      // size and the ellipsis; the whole text is in the artifact panel.
      if (cut()) line.style.removeProperty('font-size');
      continue;
    }
    const base = parseFloat(win.getComputedStyle(line).fontSize);
    let size = base;
    for (let i = 0; i < 4 && overflows(line); i += 1) {
      const next = fittedSize(size, line.scrollWidth, line.clientWidth, base);
      if (!(next < size)) break;
      size = next;
      line.style.setProperty('font-size', `${size}px`);
    }
    if (overflows(line)) line.classList.add('is-squeezed');
  }
}

// `fixed` gives the papers that never move but must not be covered (the
// year card, the envelope).
export function createFit({ cork, list, fixed = () => [], win = globalThis }) {
  let frame = null;
  const measurable = () => typeof cork?.getBoundingClientRect === 'function' && typeof win.getComputedStyle === 'function';

  function fit() {
    frame = null;
    if (!measurable()) return;
    const lis = list();
    for (const li of lis) untrim(li);
    for (const li of lis) fitText(li, win);
    const { top, left: corkLeft, width, height } = cork.getBoundingClientRect();
    if (!(height > 0)) return;
    const placed = [];
    const boxes = [];
    for (const li of lis) {
      if (!li.dataset.seatY || win.getComputedStyle(li).position !== 'absolute') continue;
      const seatY = Number(li.dataset.seatY);
      const seatX = li.dataset.seatX ? Number(li.dataset.seatX) : null;
      // Measured where it is now, then taken back to its seat.
      const nowY = Number(li.style.getPropertyValue('--y')) || seatY;
      const nowX = Number(li.style.getPropertyValue('--x')) || seatX;
      const at = extentOf(li);
      const dy = ((seatY - nowY) / 100) * height;
      const dx = seatX === null || !(width > 0) ? 0 : ((seatX - nowX) / 100) * width;
      const photo = photoOf(li, win);
      placed.push({ li, seatX, seatY, photo });
      boxes.push({
        left: at.left + dx, right: at.right + dx, top: at.top + dy, bottom: at.bottom + dy,
        trimmable: photo ? photo.getBoundingClientRect().height * MAX_TRIM : 0,
      });
    }
    for (const node of fixed()) {
      if (!node?.getBoundingClientRect || win.getComputedStyle(node).position !== 'absolute') continue;
      // The slot with its paper: the envelope's is positioned inside it.
      const r = [node, ...node.children].map((n) => n.getBoundingClientRect())
        .filter((b) => b.bottom > b.top)
        .reduce((a, b) => ({ left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), top: Math.min(a.top, b.top), bottom: Math.max(a.bottom, b.bottom) }), {
          left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity,
        });
      if (r.bottom > r.top) boxes.push({ ...r, movable: false });
    }
    const sideways = width > 0 && Number.isFinite(corkLeft);
    const moves = settle(boxes, {
      top, bottom: top + height - MARGIN,
      ...(sideways ? { left: corkLeft + MARGIN, right: corkLeft + width - MARGIN } : {}),
    });
    const at = (seat, px, size) => String(Math.round(Math.max(0, seat + (px / size) * 100) * 10) / 10);
    placed.forEach(({ li, seatX, seatY, photo }, i) => {
      const y = at(seatY, moves[i].dy, height);
      if (li.style.getPropertyValue('--y') !== y) li.style.setProperty('--y', y);
      if (seatX !== null && sideways) {
        const x = at(seatX, moves[i].dx, width);
        if (li.style.getPropertyValue('--x') !== x) li.style.setProperty('--x', x);
      }
      if (photo && moves[i].trim > 0.5) trim(photo, moves[i].trim);
    });
  }

  const schedule = () => {
    if (frame !== null || !measurable()) return;
    frame = win.requestAnimationFrame ? win.requestAnimationFrame(fit) : win.setTimeout(fit, 0);
  };

  const observer = win.ResizeObserver ? new win.ResizeObserver(schedule) : null;
  const watched = new Set();
  win.addEventListener?.('resize', schedule);
  win.document?.fonts?.ready?.then?.(schedule);
  // A pin measured mid-drop is measured again once it has landed.
  cork?.addEventListener?.('animationend', schedule);
  cork?.addEventListener?.('transitionend', schedule);

  return {
    // After the pins changed (arrived, left or filled in).
    update() {
      for (const li of list()) {
        if (observer && !watched.has(li)) {
          observer.observe(li);
          watched.add(li);
        }
      }
      schedule();
    },
    destroy() {
      observer?.disconnect();
      win.removeEventListener?.('resize', schedule);
      cork?.removeEventListener?.('animationend', schedule);
      cork?.removeEventListener?.('transitionend', schedule);
      if (frame !== null) (win.cancelAnimationFrame ?? win.clearTimeout)?.(frame);
    },
  };
}
