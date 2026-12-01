import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildScene } from './room-in-node.js';
import { TIERS } from '../../src/scene/quality.js';
import { renderTargetBytes, collectTargets } from '../../src/scene/gpu-stats.js';
import {
  postTargets,
  shadowTargets,
  renderTargetMB,
  fitPixelRatio,
} from '../../src/scene/render-budget.js';

const { createComposer } = await import('../../src/scene/post.js');

const WINDOWS = [
  [1280, 800],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
];
// A Retina display: the tier cap, not the screen, sets the ratio.
const DPR = 2;
const maxFor = (tier) => Math.min(DPR, tier.maxPixelRatio);

// The real composer, sized as main.js sizes it, on a renderer that only
// reports sizes (no WebGL in Node).
function realPostBytes({ width, height, pixelRatio, tier }) {
  const renderer = {
    getPixelRatio: () => 1,
    getSize: (v) => v.set(width, height),
  };
  const post = createComposer(renderer, null, null, tier);
  post.setSize(width, height, pixelRatio);
  return renderTargetBytes(collectTargets(post.composer, {}));
}

test('the modelled post-processing targets match the real composer and bloom', () => {
  for (const tier of Object.values(TIERS)) {
    for (const [width, height] of [...WINDOWS, [844, 390]]) {
      for (const pixelRatio of [1, 1.5, 1.75, 1.23]) {
        const size = { width, height, pixelRatio, tier };
        assert.equal(renderTargetBytes(postTargets(size)), realPostBytes(size), `${tier.name} ${width}×${height} @ ${pixelRatio}`);
      }
    }
  }
});

test('the modelled shadow maps match the lights that cast shadows', () => {
  for (const tier of Object.values(TIERS)) {
    const { scene } = buildScene(tier);
    const casters = [];
    scene.traverse((o) => {
      if (o.isLight && o.castShadow) casters.push(o.shadow.mapSize.x * o.shadow.mapSize.y);
    });
    const modelled = shadowTargets(tier).map((t) => t.width * t.height);
    assert.deepEqual(modelled.sort(), casters.sort(), tier.name);
  }
});

test('render targets stay within the tier budget on every window size', () => {
  for (const tier of Object.values(TIERS)) {
    for (const [width, height] of WINDOWS) {
      const pixelRatio = fitPixelRatio({ width, height, max: maxFor(tier), tier });
      const mb = renderTargetMB({ width, height, pixelRatio, tier });
      assert.ok(mb <= tier.renderTargetMB, `${tier.name} ${width}×${height} @ ${pixelRatio}: ${mb.toFixed(1)} MB`);
      // Only as low as the budget needs: one step up would go over.
      if (pixelRatio < maxFor(tier)) {
        assert.ok(renderTargetMB({ width, height, pixelRatio: pixelRatio + 0.01, tier }) > tier.renderTargetMB);
      }
    }
  }
  assert.equal(TIERS.high.renderTargetMB, 150);
  assert.equal(TIERS.low.renderTargetMB, 40);
});

test('the high tier keeps its pixel ratio at 1280×800 and below', () => {
  const high = TIERS.high;
  for (const [width, height] of [[1280, 800], [1280, 720], [1024, 768], [800, 600]]) {
    assert.equal(fitPixelRatio({ width, height, max: maxFor(high), tier: high }), 1.75, `${width}×${height}`);
  }
  // Without a Retina screen nothing changes either.
  assert.equal(fitPixelRatio({ width: 1280, height: 800, max: 1, tier: high }), 1);
});

test('the mid tier has an 80 MB render-target budget and keeps its pixel ratio on a small laptop', () => {
  const mid = TIERS.mid;
  assert.equal(mid.renderTargetMB, 80);
  for (const [width, height] of [[1024, 640], [1280, 720], [1280, 800]]) {
    assert.equal(fitPixelRatio({ width, height, max: maxFor(mid), tier: mid }), 1.5, `${width}×${height}`);
  }
});

test('the low tier keeps its pixel ratio on a phone', () => {
  const low = TIERS.low;
  for (const [width, height] of [[844, 390], [390, 844], [375, 667]]) {
    assert.equal(fitPixelRatio({ width, height, max: maxFor(low), tier: low }), 1.5, `${width}×${height}`);
  }
});

test('a bigger window never gets a higher pixel ratio', () => {
  for (const tier of Object.values(TIERS)) {
    let previous = Infinity;
    for (const [width, height] of WINDOWS) {
      const ratio = fitPixelRatio({ width, height, max: maxFor(tier), tier });
      assert.ok(ratio <= previous, `${tier.name} ${width}×${height}`);
      previous = ratio;
    }
  }
});
