import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fallbackLayout, overlaps, rotatedBounds } from '../../src/tunnel/fallback-layout.js';
import { measuredZone } from '../../src/tunnel/fallback-zones.js';

// The fallback screens, and the papers' spread of shapes.
const SCREENS = [[1440, 900], [820, 1180], [390, 844], [360, 740], [320, 568], [1920, 1080]];
const ASPECTS = [0.8, 1.6, 0.7, 2.2, 1, 0.75];

// The controls as tunnel.css and the utility cluster's CSS place them: the
// top bar (Skip Travel left, the cluster right) is 44px tall, 20px down
// (16px in portrait), and spans the width; the caption is centred, at most
// min(90vw, 680px) wide, and here as tall as three lines, its tallest.
function controls(width, height) {
  const portrait = height >= width;
  const inset = portrait ? 16 : 20;
  const font = portrait ? 16 : 17;
  const capWidth = Math.min(0.9 * width, 680);
  const capBottom = height - (portrait ? 24 : 0.06 * height + 24);
  return {
    'top bar': { left: 0, right: width, top: 0, bottom: inset + 44 },
    caption: {
      left: (width - capWidth) / 2, right: (width + capWidth) / 2, top: capBottom - (3 * 1.5 * font + 12), bottom: capBottom,
    },
  };
}

test('the DOM fallback keeps every paper off the top controls and the caption, at every screen size', () => {
  for (const [width, height] of SCREENS) {
    const slots = fallbackLayout({ width, height, aspects: ASPECTS }).filter(Boolean);
    assert.ok(slots.length >= 2, `${width}×${height} keeps ${slots.length} papers`);
    for (const slot of slots) {
      for (const [name, zone] of Object.entries(controls(width, height))) {
        assert.ok(!overlaps(rotatedBounds(slot), zone), `paper over the ${name} at ${width}×${height}`);
      }
    }
  }
});

test('the DOM fallback also clears the measured controls, such as a cluster wrapped to two rows', () => {
  const [width, height] = [1024, 640];
  const cluster = { left: 560, right: width - 20, top: 20, bottom: 116 };
  const slots = fallbackLayout({ width, height, aspects: ASPECTS, avoid: [measuredZone(cluster)] }).filter(Boolean);
  assert.ok(slots.length >= 2);
  for (const slot of slots) assert.ok(!overlaps(rotatedBounds(slot), cluster));
});
