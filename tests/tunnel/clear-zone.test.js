import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxDistance, project, yearBox, yearScale } from '../../src/tunnel/clear-zone.js';
import { fragmentAlpha, fragmentPose, placement, planeSize } from '../../src/tunnel/flight.js';
import { seeded } from '../../src/tunnel/art-kit.js';
import { FULL, frameAt } from '../../src/tunnel/sequence.js';
import { fallbackLayout, fallbackYearBox, overlaps, rotatedBounds } from '../../src/tunnel/fallback-layout.js';

const FOV = 50;
const SCREENS = [[1440, 900], [390, 844], [360, 740], [820, 1180]];

// A high-tier flight of seeded fragments with a spread of paper shapes.
function flight(seed, count = 24) {
  const rand = seeded(seed);
  return Array.from({ length: count }, (_, i) => {
    const place = placement(i, count, rand);
    return { place, size: planeSize(place, 0.5 + (i % 5) * 0.6) };
  });
}

// The corners of a fragment's plane after its tumble, on screen.
function footprint(pose, size, tanHalf) {
  const { rx, ry, rz } = pose;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => {
    let x = (u * size.width) / 2;
    let y = (v * size.height) / 2;
    let z = 0;
    // Three.js Euler XYZ: the point turns by Z, then Y, then X.
    [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
    [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
    [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
    return project(pose.x + x, pose.y + y, pose.z + z, tanHalf);
  });
}

// Reduced motion has no flight at all (the still DOM tunnel); its pinned
// papers are checked by the fallback layout test below.
test('no visible fragment ever covers the year in flight, at every screen size', () => {
  for (const seed of [1, 1985, 4242]) {
    const items = flight(seed);
    for (const [w, h] of SCREENS) {
      for (let t = 0; t <= FULL.click; t += 100) {
        const f = frameAt(t);
        const tanHalf = Math.tan(((FOV + f.fovBreath) / 2) * (Math.PI / 180));
        const box = yearBox(yearScale(f, w, h));
        items.forEach(({ place, size }, i) => {
          const pose = fragmentPose(place, f);
          if (pose.z > -0.3) return; // at the camera: crumbled away
          if (fragmentAlpha(pose, size, f.fragments, box, tanHalf) === 0) return;
          for (const p of footprint(pose, size, tanHalf)) {
            assert.ok(boxDistance(p.x, p.y, box) > 0, `fragment ${i} over the year at ${t} ms, ${w}×${h}, seed ${seed}`);
          }
        });
      }
    }
  }
});

test('the clear zone never empties the cruise: papers are in flight beside the year all the way', () => {
  for (const [w, h, count, least] of [[1440, 900, 24, 2], [390, 844, 10, 1]]) {
    const items = flight(1985, count);
    for (let t = 3000; t <= 9400; t += 250) {
      const f = frameAt(t);
      const tanHalf = Math.tan(((FOV + f.fovBreath) / 2) * (Math.PI / 180));
      const box = yearBox(yearScale(f, w, h));
      const shown = items.filter(({ place, size }) => fragmentAlpha(fragmentPose(place, f), size, 1, box, tanHalf) > 0.5).length;
      assert.ok(shown >= least, `${shown} shown at ${t} ms, ${w}×${h}`);
    }
  }
});

test('the DOM fallback pins its papers clear of the year at every screen size', () => {
  const aspects = [0.8, 1.6, 0.7, 2.2, 1, 0.75];
  for (const [width, height] of [...SCREENS, [320, 568], [1920, 1080]]) {
    const year = fallbackYearBox(width, height);
    const slots = fallbackLayout({ width, height, aspects });
    assert.ok(slots.filter(Boolean).length >= 2, `${width}×${height} keeps papers`);
    for (const slot of slots.filter(Boolean)) assert.ok(!overlaps(rotatedBounds(slot), year), `${width}×${height}`);
  }
});
