// Authored SVG for the mystery pin, shared by the board's faces and
// the panel's fronts: a night sky with a reported light over the hills (the
// UFO look) and a case file's magnifier over a question mark (the mystery
// look). Decorative: no words, no image, aria-hidden. Colours come from CSS
// (`.ufo-art__*`, `.case-art__*`), so each skin tints them.
const shape = (tag, attrs) => [`svg:${tag}`, attrs];
const svg = (className, viewBox, children) => ['svg:svg', { className, viewBox, 'aria-hidden': 'true', focusable: 'false' }, ...children];

const STARS = [[14, 14, 1.1], [30, 26, 0.8], [52, 10, 1], [84, 18, 1.2], [92, 40, 0.8], [8, 44, 0.9], [66, 30, 0.7]];

// A grainy night: stars, a saucer of lights with a soft beam, dark hills.
export function ufoScene(className = 'ufo-art') {
  return svg(className, '0 0 100 75', [
    shape('rect', { className: 'ufo-art__sky', width: '100', height: '75' }),
    ...STARS.map(([cx, cy, r]) => shape('circle', { className: 'ufo-art__star', cx: String(cx), cy: String(cy), r: String(r) })),
    shape('path', { className: 'ufo-art__beam', d: 'M52 31 L38 64 L70 64 Z' }),
    shape('ellipse', { className: 'ufo-art__glow', cx: '54', cy: '28', rx: '20', ry: '8' }),
    shape('ellipse', { className: 'ufo-art__dome', cx: '54', cy: '25', rx: '6', ry: '4' }),
    shape('ellipse', { className: 'ufo-art__hull', cx: '54', cy: '29', rx: '14', ry: '3.6' }),
    ...[44, 50, 56, 62].map((cx) => shape('circle', { className: 'ufo-art__light', cx: String(cx), cy: '29.4', r: '1.2' })),
    shape('path', { className: 'ufo-art__hills', d: 'M0 62 Q18 50 34 60 T66 58 T100 56 V75 H0 Z' }),
  ]);
}

// A magnifier over a large question mark: something nobody has explained.
export function caseGlyph(className = 'case-art') {
  return svg(className, '0 0 60 60', [
    shape('path', { className: 'case-art__mark', d: 'M22 20 Q22 10 31 10 Q40 10 40 19 Q40 25 33 28 Q30 30 30 35 V38' }),
    shape('circle', { className: 'case-art__dot', cx: '30', cy: '45', r: '2.6' }),
    shape('circle', { className: 'case-art__lens', cx: '36', cy: '34', r: '11' }),
    shape('path', { className: 'case-art__handle', d: 'M44 42 L54 52' }),
  ]);
}
