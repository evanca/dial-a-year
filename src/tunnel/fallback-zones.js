// Screen areas the DOM fallback's papers keep out of besides the year:
// the top control bar (Skip Travel on the left, the utility cluster on the
// right) and the whisper's line at the bottom. Pure, in CSS pixels, from
// the same numbers as their CSS (tunnel.css, the utility cluster's style).
// `push` says which way a paper moves to clear the zone.

export const ZONE_GAP = 12;
// Both bars sit 20px from the top (16px in portrait) and are 44px tall.
const BAR_HEIGHT = 44;
// The longest whisper set in the reading face, with room to spare.
const CAPTION_TEXT_WIDTH = 560;

export const isPortrait = (width, height) => height >= width;

export function topBarZone(width, height) {
  const inset = isPortrait(width, height) ? 16 : 20;
  return { left: 0, right: width, top: 0, bottom: inset + BAR_HEIGHT + ZONE_GAP, push: 'down' };
}

// The caption at its tallest: centred, at most min(90vw, 680px) wide, the
// longest line wrapped to as many lines as it needs.
export function captionZone(width, height) {
  const portrait = isPortrait(width, height);
  const font = portrait ? 16 : 18;
  const boxWidth = Math.min(0.9 * width, 680);
  const lines = Math.max(1, Math.ceil(CAPTION_TEXT_WIDTH / (boxWidth - 28)));
  const bottom = height - (portrait ? 24 : 0.06 * height + 24);
  const top = bottom - (lines * 1.4 * font + 16);
  return {
    left: width / 2 - boxWidth / 2 - ZONE_GAP,
    right: width / 2 + boxWidth / 2 + ZONE_GAP,
    top: top - ZONE_GAP,
    bottom: height,
    push: 'up',
  };
}

export const controlZones = (width, height) => [topBarZone(width, height), captionZone(width, height)];

// A measured control (getBoundingClientRect), padded, as a top-bar zone.
export const measuredZone = (r) => ({
  left: r.left - ZONE_GAP, right: r.right + ZONE_GAP, top: r.top - ZONE_GAP, bottom: r.bottom + ZONE_GAP, push: 'down',
});
