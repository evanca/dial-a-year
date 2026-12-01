// Render-target memory per window size, for the render budget. The shadow maps
// are fixed per tier; the composer's two targets and the bloom chain grow
// with the drawing buffer. A big window gets a pixel ratio just low enough
// to keep the tier inside its budget; every smaller window keeps the cap.
//
// The targets are modelled as three.js sizes them (EffectComposer,
// UnrealBloomPass, the shadow maps) and counted by gpu-stats.js.

import { renderTargetBytes } from './gpu-stats.js';

const HALF_FLOAT = 1016;
const UNSIGNED_BYTE = 1009;
const BLOOM_MIPS = 5;
const MB = 1024 * 1024;

const target = (width, height, type) => ({ width, height, depthBuffer: true, texture: { type } });

// The composer's read and write buffers and, on bloom tiers, the bloom chain:
// a bright pass at half size, then five blur levels, each halved again.
export function postTargets({ width, height, pixelRatio, tier }) {
  const w = width * pixelRatio;
  const h = height * pixelRatio;
  const targets = [target(w, h, HALF_FLOAT), target(w, h, HALF_FLOAT)];
  if (!tier.bloom) return targets;
  let x = Math.round(w / 2);
  let y = Math.round(h / 2);
  targets.push(target(x, y, HALF_FLOAT));
  for (let i = 0; i < BLOOM_MIPS; i++) {
    targets.push(target(x, y, HALF_FLOAT), target(x, y, HALF_FLOAT));
    x = Math.round(x / 2);
    y = Math.round(y / 2);
  }
  return targets;
}

// The lamp's shadow map and, where the window casts one, the moon's at half size.
export function shadowTargets(tier) {
  const size = tier.shadowMapSize;
  const targets = [target(size, size, UNSIGNED_BYTE)];
  if (tier.windowShadow) targets.push(target(size / 2, size / 2, UNSIGNED_BYTE));
  return targets;
}

export function renderTargetMB({ width, height, pixelRatio, tier }) {
  return renderTargetBytes([...postTargets({ width, height, pixelRatio, tier }), ...shadowTargets(tier)]) / MB;
}

// The highest pixel ratio, up to `max`, whose targets fit the tier's budget,
// in steps of 0.01. Never below 0.25, however large the window.
export function fitPixelRatio({ width, height, max, tier }) {
  const fits = (pixelRatio) => renderTargetMB({ width, height, pixelRatio, tier }) <= tier.renderTargetMB;
  if (fits(max)) return max;
  let ratio = Math.floor(max * 100) / 100;
  while (ratio > 0.25 && !fits(ratio)) ratio = Math.round((ratio - 0.01) * 100) / 100;
  return ratio;
}
