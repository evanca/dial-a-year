import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createFlicker, MAX_FLICKER_HZ, MAX_FLICKER_SWING, LAMP_FLICKER, CANDLE_FLICKER, CRT_FLICKER,
} from '../../src/ambient/flicker.js';

const PRESETS = { lamp: LAMP_FLICKER, candle: CANDLE_FLICKER, crt: CRT_FLICKER };

// Share of a signal's AC energy above `cutHz`, from a Hann-windowed DFT of
// `seconds` sampled at `rate` Hz.
function energyAbove(sample, cutHz, { seconds = 50, rate = 40 } = {}) {
  const n = seconds * rate;
  const xs = [];
  for (let i = 0; i < n; i++) xs.push(sample(i / rate));
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const windowed = xs.map((x, i) => (x - mean) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1))));
  let total = 0;
  let above = 0;
  for (let k = 1; k < n / 2; k++) {
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * k * i) / n;
      re += windowed[i] * Math.cos(a);
      im -= windowed[i] * Math.sin(a);
    }
    const power = re * re + im * im;
    total += power;
    if (k / seconds > cutHz) above += power;
  }
  return above / total;
}

test('no preset flickers faster than 3 Hz (WCAG 2.3.1)', () => {
  for (const [name, parts] of Object.entries(PRESETS)) {
    for (const [hz] of parts) assert.ok(hz <= MAX_FLICKER_HZ, `${name} part at ${hz} Hz`);
    const flicker = createFlicker(parts);
    // Measured, not just declared: the signal itself has no energy above 3 Hz.
    const share = energyAbove((t) => flicker.sample(t), MAX_FLICKER_HZ + 0.1);
    assert.ok(share < 0.01, `${name}: ${(share * 100).toFixed(2)}% of its flicker is above 3 Hz`);
  }
});

test('a part faster than 3 Hz or a big swing is refused', () => {
  assert.throws(() => createFlicker([[3.5, 0.01, 0]]), /over 3 Hz/);
  assert.throws(() => createFlicker([[0, 0.01, 0]]));
  assert.throws(() => createFlicker([[1, 0.08, 0], [2, 0.05, 0]]), /swing/);
});

test('every flicker is slight: the lamp under 3%, nothing over 10%', () => {
  for (const [name, parts] of Object.entries(PRESETS)) {
    const flicker = createFlicker(parts);
    let low = Infinity;
    let high = -Infinity;
    for (let t = 0; t < 120; t += 0.01) {
      const v = flicker.sample(t);
      low = Math.min(low, v);
      high = Math.max(high, v);
    }
    assert.ok(high - 1 <= flicker.swing + 1e-9 && 1 - low <= flicker.swing + 1e-9, name);
    assert.ok(flicker.swing <= MAX_FLICKER_SWING, name);
    // It does move.
    assert.ok(high - low > 0.005, `${name} is still`);
  }
  assert.ok(createFlicker(LAMP_FLICKER).swing <= 0.03);
});
