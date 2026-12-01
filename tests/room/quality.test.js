import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TIERS, pickTier, medianGap, probeFrameGap, createAdaptiveResolution } from '../../src/scene/quality.js';
import { EFFECTS } from '../../src/haunts/effects/index.js';
import { textureBytes, renderTargetBytes } from '../../src/scene/gpu-stats.js';

test('a laptop gets the high tier, a phone or a weak machine the low one', () => {
  assert.equal(pickTier({ touch: false, cores: 8, memory: 8, shortSide: 900 }), TIERS.high);
  assert.equal(pickTier({ touch: true, cores: 8, memory: 8, shortSide: 390 }), TIERS.low);
  assert.equal(pickTier({ touch: false, cores: 4, memory: 8, shortSide: 1080 }), TIERS.low);
  assert.equal(pickTier({ touch: false, cores: 8, memory: 2, shortSide: 1080 }), TIERS.low);
  // A large touch screen (tablet, touch laptop) with real hardware stays high.
  assert.equal(pickTier({ touch: true, cores: 8, memory: 8, shortSide: 1180 }), TIERS.high);
});

test('?quality=mid forces the mid tier', () => {
  assert.equal(pickTier({ search: '?quality=mid', cores: 16 }), TIERS.mid);
});

test('the mid tier sits between low and high on every GPU cost', () => {
  const { high, mid, low } = TIERS;
  for (const key of ['maxPixelRatio', 'renderTargetMB', 'textureScale', 'anisotropy', 'shadowMapSize', 'dust', 'ambientFps', 'staticFrames', 'candies', 'books', 'fringe']) {
    assert.ok(low[key] <= mid[key] && mid[key] <= high[key], key);
  }
  assert.equal(mid.bloom, false);
  assert.equal(mid.windowShadow, true);
});

test('each tier names the haunt list it runs; mid runs low\'s, which leaves out the polaroid', () => {
  const listFor = (tier) => EFFECTS.filter((e) => e.tiers.includes(tier.hauntTier)).map((e) => e.id);
  assert.equal(TIERS.high.hauntTier, 'high');
  assert.equal(TIERS.low.hauntTier, 'low');
  assert.deepEqual(listFor(TIERS.mid), listFor(TIERS.low));
  assert.ok(listFor(TIERS.high).includes('polaroid'));
  assert.ok(!listFor(TIERS.mid).includes('polaroid'));
  for (const tier of Object.values(TIERS)) assert.ok(EFFECTS.some((e) => e.tiers.includes(tier.hauntTier)), tier.name);
});

test('?quality forces a tier; an unknown value falls back to the guess', () => {
  assert.equal(pickTier({ search: '?quality=low', cores: 16 }), TIERS.low);
  assert.equal(pickTier({ search: '?view=dial&quality=high', touch: true, shortSide: 360 }), TIERS.high);
  assert.equal(pickTier({ search: '?quality=ultra', touch: true, shortSide: 360 }), TIERS.low);
});

test('the low tier caps every GPU cost below the high tier', () => {
  const { high, low } = TIERS;
  for (const key of ['maxPixelRatio', 'textureScale', 'anisotropy', 'shadowMapSize', 'dust', 'ambientFps', 'staticFrames', 'candies', 'books', 'fringe']) {
    assert.ok(low[key] < high[key], key);
  }
  assert.equal(low.bloom, false);
  assert.equal(low.practicalLights, false);
  assert.equal(low.windowShadow, false);
});

test('the idle room is bounded on every tier and cheaper on low', () => {
  const { high, low } = TIERS;
  for (const tier of [high, low]) {
    assert.ok(Number.isInteger(tier.dust) && tier.dust > 0 && tier.dust <= 600, `${tier.name} dust ${tier.dust}`);
    assert.ok(tier.ambientFps >= 15 && tier.ambientFps <= 30, `${tier.name} fps ${tier.ambientFps}`);
    assert.ok(tier.staticFrames >= 2 && tier.staticFrames <= 6, `${tier.name} static frames`);
  }
  assert.ok(low.dust <= 200);
  assert.equal(high.rain, 'full');
  assert.equal(low.rain, 'simple');
});

function run(adaptive, gaps, start = 0) {
  let now = start;
  adaptive.frame(now);
  for (const gap of gaps) adaptive.frame((now += gap));
  return now;
}

test('slow frames during a move lower the pixel ratio a step at a time, never below 1', () => {
  const changes = [];
  const adaptive = createAdaptiveResolution({ max: 2, onChange: (r) => changes.push(r), sample: 4 });
  run(adaptive, [50, 50, 50, 50]);
  assert.deepEqual(changes, [1.5]);
  run(adaptive, [50, 50, 50, 50], 1000);
  run(adaptive, [50, 50, 50, 50], 2000);
  assert.deepEqual(changes, [1.5, 1.13, 1]);
  run(adaptive, [80, 80, 80, 80], 3000);
  assert.equal(adaptive.ratio, 1);
  assert.equal(changes.length, 3);
});

test('fast frames and idle pauses never lower the pixel ratio', () => {
  const changes = [];
  const adaptive = createAdaptiveResolution({ max: 2, onChange: (r) => changes.push(r), sample: 4 });
  run(adaptive, [16, 17, 16, 17, 16, 17, 16, 17]);
  // Frames are drawn only while something moves; a long gap is a pause.
  run(adaptive, [5000, 16, 9000, 16, 7000, 16], 500);
  assert.deepEqual(changes, []);
  assert.equal(adaptive.ratio, 2);
});

test('idle-room frames lower the ratio only when they miss their own budget', () => {
  const idleBudget = (1000 / 30) * 1.5;
  const make = (changes) => createAdaptiveResolution({ max: 1.75, onChange: (r) => changes.push(r), sample: 4 });
  const feed = (a, gaps) => { let t = 0; a.frame(t, idleBudget, 1000); for (const g of gaps) a.frame((t += g), idleBudget, 1000); };
  const fast = [];
  feed(make(fast), [33, 50, 33, 33, 50, 33, 33, 33]);
  assert.deepEqual(fast, []);
  const slow = [];
  feed(make(slow), [400, 400, 400, 400]);
  assert.deepEqual(slow, [1.31]);
  // A pause over the cap (hidden tab) is not a slow frame.
  const paused = [];
  feed(make(paused), [5000, 5000, 5000, 5000, 5000]);
  assert.deepEqual(paused, []);
});

test('texture memory counts each shared image once, with its mipmaps', () => {
  const image = { width: 256, height: 128 };
  const texture = { isTexture: true, generateMipmaps: true, source: { data: image } };
  const flat = { isTexture: true, generateMipmaps: false, source: { data: { width: 64, height: 64 } } };
  const scene = {
    traverse(visit) {
      visit({ material: { map: texture, roughnessMap: texture } });
      visit({ material: [{ map: texture }, { emissiveMap: flat }] });
      visit({});
    },
  };
  assert.equal(textureBytes(scene), 256 * 128 * 4 * (4 / 3) + 64 * 64 * 4);
});

test('render target memory uses the real texel size and the depth buffer', () => {
  const half = { width: 100, height: 50, depthBuffer: true, texture: { type: 1016 } };
  const byte = { width: 10, height: 10, depthBuffer: false, texture: { type: 1009 } };
  assert.equal(renderTargetBytes([half, byte, null]), 100 * 50 * 12 + 10 * 10 * 4);
});

test('Chrome with deviceMemory: memory still decides, a slow probe only lowers', () => {
  assert.equal(pickTier({ cores: 6, memory: 8 }), TIERS.high);
  assert.equal(pickTier({ cores: 8, memory: 4 }), TIERS.low);
  assert.equal(pickTier({ cores: 8, memory: 8, frameMs: 16 }), TIERS.high);
  assert.equal(pickTier({ cores: 8, memory: 8, frameMs: 40 }), TIERS.low);
});

test('Safari-like input (no deviceMemory): a strong laptop stays high, anything doubtful goes low', () => {
  const mac = { cores: 8, memory: null, shortSide: 900, longSide: 1440, pixelRatio: 2 };
  assert.equal(pickTier(mac), TIERS.high);
  assert.equal(pickTier({ ...mac, frameMs: 17 }), TIERS.high);
  assert.equal(pickTier({ ...mac, cores: 6 }), TIERS.mid);
  assert.equal(pickTier({ ...mac, cores: 5 }), TIERS.mid);
  assert.equal(pickTier({ ...mac, touch: true, shortSide: 390, longSide: 844, pixelRatio: 3 }), TIERS.low);
  assert.equal(pickTier({ ...mac, shortSide: 1440, longSide: 2560, pixelRatio: 2 }), TIERS.mid);
  assert.equal(pickTier({ ...mac, cores: 6, frameMs: 40 }), TIERS.low, 'a slow probe still wins');
  assert.equal(pickTier({ ...mac, cores: 4 }), TIERS.low);
});

test('Firefox-like input (no deviceMemory, odd values) never picks heavier than Chrome would', () => {
  assert.equal(pickTier({ cores: 12, memory: undefined }), TIERS.high);
  assert.equal(pickTier({ cores: 12, memory: undefined, frameMs: 33 }), TIERS.low);
  assert.equal(pickTier({ cores: 4, memory: undefined }), TIERS.low);
  assert.equal(pickTier({ cores: 8, memory: 0 }), pickTier({ cores: 8, memory: null }));
});

test('a failing probe adds nothing', () => {
  for (const frameMs of [null, undefined, NaN]) {
    assert.equal(pickTier({ cores: 8, frameMs }), TIERS.high);
  }
  assert.equal(medianGap([0, 16, 32]), null);
  assert.equal(medianGap([0, 1000, 2000, 3000, 4000, 5000, 6000]), null);
  assert.equal(probeFrameGap(10, undefined)(), null);
});

test('the probe takes the median gap and ignores one paused frame', () => {
  assert.equal(medianGap([0, 16, 32, 48, 64, 80, 96]), 16);
  assert.equal(medianGap([0, 16, 32, 700, 716, 732, 748]), 16);
  const queue = [];
  let t = 0;
  const get = probeFrameGap(7, (cb) => queue.push(cb));
  assert.equal(get(), null);
  while (queue.length) queue.shift()((t += 20));
  assert.equal(get(), 20);
});
