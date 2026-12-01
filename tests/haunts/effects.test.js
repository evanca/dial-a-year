import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EFFECTS, effectById } from '../../src/haunts/effects/index.js';
import { hauntSettings } from '../../src/haunts/envelope.js';
import { GHOST_TURN } from '../../src/haunts/effects/shelf-ghost.js';
import { DIP_DEPTH } from '../../src/haunts/effects/polaroid.js';
import { HAUNT_CUES, HAUNT_CUE_IDS } from '../../src/haunts/sound-cues.js';
import { CUES } from '../../src/audio/cues.js';

const STANDARD = { gentle: false, reduced: false };
const GENTLE = { gentle: true, reduced: false };
const REDUCED = { gentle: false, reduced: true };
const plan = (id, settings) => effectById(id).plan(settings);
// Samples of a pose over the whole effect, every 20 ms.
function samples(id, settings, pick) {
  const p = plan(id, settings);
  const out = [];
  for (let t = 0; t <= p.duration; t += 20) out.push(pick(effectById(id).pose(t, p)));
  return out;
}
const max = (list) => Math.max(...list);

test('Muted intensity keeps the Standard visuals', () => {
  assert.deepEqual(hauntSettings({ intensity: 'muted' }), { gentle: false, reduced: false });
  assert.deepEqual(hauntSettings({ intensity: 'gentle', reduced: true }), { gentle: true, reduced: true });
});

test('the issue\'s skips: reduced motion skips the lava face', () => {
  assert.equal(plan('lava-face', REDUCED), null);
  for (const id of ['tv-silhouette', 'shelf-ghost', 'handprint', 'polaroid']) {
    for (const s of [STANDARD, GENTLE, REDUCED, { gentle: true, reduced: true }]) assert.ok(plan(id, s), `${id} runs`);
  }
});

test('the timings from the issue', () => {
  assert.equal(plan('tv-silhouette', STANDARD).duration, 4000);
  assert.equal(plan('shelf-ghost', STANDARD).duration, 900);
  assert.equal(plan('handprint', STANDARD).duration, 8200);
  assert.equal(plan('lava-face', STANDARD).duration, 4600);
  // A dip, 6 s held, a dip back.
  assert.equal(plan('polaroid', STANDARD).duration, 6600);
});

test('every effect starts and ends at rest', () => {
  const rest = {
    'tv-silhouette': (p) => p.mask,
    handprint: (p) => p.opacity,
    'lava-face': (p) => p.face,
    polaroid: (p) => (p.swapped ? 1 : 0) + (1 - p.lamp),
  };
  for (const [id, pick] of Object.entries(rest)) {
    const p = plan(id, STANDARD);
    assert.equal(pick(effectById(id).pose(0, p)), 0, `${id} at 0`);
    assert.equal(pick(effectById(id).pose(p.duration, p)), 0, `${id} at the end`);
  }
});

test('TV silhouette: Gentle is half strength and idle only', () => {
  assert.equal(max(samples('tv-silhouette', STANDARD, (p) => p.mask)), 1);
  assert.equal(max(samples('tv-silhouette', GENTLE, (p) => p.mask)), 0.5);
  assert.deepEqual(plan('tv-silhouette', GENTLE).states, ['PHONE_READY']);
});

test('TV creature: crawls up, presses the hand, turns at the peak, slides and drops out with one burst', () => {
  const tv = effectById('tv-silhouette');
  const p = plan('tv-silhouette', STANDARD);
  const at = (t) => tv.pose(t, p);
  assert.ok(at(500).rise > 0 && at(500).rise < 1 && at(500).hand === 0, 'climbing in, no hand yet');
  const peak = at(p.peak);
  assert.deepEqual([peak.rise, peak.hand, peak.press, peak.slide, peak.turn, peak.mask], [1, 1, 1, 0, 1, 1], 'up, hand flat on the glass, head turned');
  assert.ok(at(3200).slide > 0.5 && at(3200).hand < 1 && at(3200).hand > 0, 'the hand slides down and fades');
  assert.equal(at(3700).rise, 0, 'dropped out');
  const bursts = samples('tv-silhouette', STANDARD, (q) => q.burst);
  const rises = bursts.filter((b, i) => i > 0 && b > 0 && bursts[i - 1] === 0).length;
  assert.equal(rises, 1, 'one burst of static');
  assert.ok(Math.max(...bursts) <= 1);
  const glitched = samples('tv-silhouette', STANDARD, (q) => q.glitch);
  assert.equal(glitched.filter((g, i) => i > 0 && g && !glitched[i - 1]).length, 1, 'one glitch line');
});

test('TV creature: reduced motion holds a still of the pressed hand and only fades', () => {
  const p = plan('tv-silhouette', REDUCED);
  assert.equal(p.variant, 'still');
  const poses = [];
  for (let t = 0; t <= p.duration; t += 20) poses.push(effectById('tv-silhouette').pose(t, p));
  assert.ok(poses.every((q) => q.rise === 1 && q.hand === 1 && q.slide === 0 && q.burst === 0 && q.glitch === 0 && q.sway === 0), 'nothing moves or flickers');
  assert.equal(Math.max(...poses.map((q) => q.mask)), 1);
});

test('shelf ghost: 25° over 900 ms; reduced motion is already turned; Gentle is silent', () => {
  const angles = samples('shelf-ghost', STANDARD, (p) => p.angle);
  assert.equal(angles[0], 0);
  assert.ok(Math.abs(angles.at(-1) - GHOST_TURN) < 1e-9);
  assert.ok(angles.every((a, i) => i === 0 || a >= angles[i - 1]), 'turns one way only');
  assert.ok(Math.abs(effectById('shelf-ghost').pose(0, plan('shelf-ghost', REDUCED)).angle - GHOST_TURN) < 1e-9);
  assert.deepEqual(plan('shelf-ghost', GENTLE).cues, []);
  assert.equal(effectById('shelf-ghost').lasting, true);
});

test('handprint at 60% in Gentle; a still hand under reduced motion', () => {
  assert.equal(max(samples('handprint', STANDARD, (p) => p.opacity)), 1);
  assert.ok(Math.abs(max(samples('handprint', GENTLE, (p) => p.opacity)) - 0.6) < 1e-9);
  // Reduced motion: pressed the whole time, no drag, no slide; only a fade.
  for (const p of samples('handprint', REDUCED, (q) => q)) {
    assert.deepEqual([p.press, p.drag, p.away], [1, 0, 0]);
    assert.equal(p.opacity, p.gain);
  }
  assert.equal(max(samples('handprint', REDUCED, (p) => p.opacity)), 1);
});

test('handprint: presses in, drags, slides away, leaves a print that fades', () => {
  const p = plan('handprint', STANDARD);
  const at = (t) => effectById('handprint').pose(t, p);
  assert.equal(at(p.peak).press, 1, 'pressed flat at the peak');
  assert.equal(at(2000).drag, 0, 'no drag before the squeak');
  assert.deepEqual(p.cues, [{ at: 2600, id: 'sfx/glass_finger_squeak' }], 'the squeak as the fingers drag');
  assert.equal(at(4400).drag, 1, 'the drag is done before it slides away');
  const gone = at(5800);
  assert.equal(gone.away, 1);
  assert.equal(gone.print, 1, 'the print is left on the glass');
  assert.ok(gone.opacity > 0);
  assert.ok(at(7000).print < 1 && at(7000).print > 0, 'then it fades');
});

test('lava face: a fainter face in Gentle', () => {
  assert.equal(max(samples('lava-face', STANDARD, (p) => p.face)), 1);
  assert.ok(max(samples('lava-face', GENTLE, (p) => p.face)) < 1);
  assert.equal(max(samples('lava-face', GENTLE, (p) => p.strength)), 0.6);
});

test('lava face: calm, through the frames to the scream at the peak, then calm again', () => {
  const p = plan('lava-face', STANDARD);
  const stage = samples('lava-face', STANDARD, (s) => s.stage);
  assert.equal(stage[0], 0);
  assert.equal(stage.at(-1), 6);
  assert.ok(stage.every((s, i) => i === 0 || s >= stage[i - 1]), 'the frames never run backwards');
  assert.equal(effectById('lava-face').pose(p.peak, p).stage, 3);
});

test('polaroid: one soft dip each way, never a flicker, never more than 10%', () => {
  const lamp = samples('polaroid', STANDARD, (p) => p.lamp);
  assert.ok(Math.min(...lamp) >= 1 - DIP_DEPTH - 1e-9);
  assert.equal(DIP_DEPTH, 0.1);
  // Count dips: runs of frames below rest.
  const dips = lamp.reduce((n, v, i) => n + (v < 1 && (i === 0 || lamp[i - 1] === 1) ? 1 : 0), 0);
  assert.equal(dips, 2);
  const swaps = samples('polaroid', STANDARD, (p) => p.swapped);
  const changes = swaps.filter((v, i) => i > 0 && v !== swaps[i - 1]).length;
  assert.equal(changes, 2, 'swaps once in, once out');
  // Reduced motion and Gentle keep it as it is.
  assert.deepEqual(samples('polaroid', REDUCED, (p) => p.lamp), lamp);
  assert.deepEqual(samples('polaroid', GENTLE, (p) => p.lamp), lamp);
});

test('cord twitch: two tugs that spring back; Gentle one softer tug; reduced motion slides', () => {
  for (const s of [STANDARD, GENTLE, REDUCED]) {
    const p = plan('cord-twitch', s);
    const end = effectById('cord-twitch').pose(p.duration, p);
    assert.deepEqual(effectById('cord-twitch').pose(0, p), { pull: 0, late: 0, hop: 0 }, 'at rest at 0');
    assert.ok(Math.abs(end.pull) + Math.abs(end.late) + end.hop < 1e-9, 'at rest at the end');
    assert.deepEqual(p.cues, [], 'no sound: visuals only');
  }
  const pull = samples('cord-twitch', STANDARD, (p) => p.pull);
  assert.ok(Math.abs(effectById('cord-twitch').pose(plan('cord-twitch', STANDARD).peak, plan('cord-twitch', STANDARD)).pull - 1) < 1e-9, 'full pull at the peak');
  assert.ok(Math.min(...pull) < -0.1, 'the loop springs back past rest');
  assert.ok(Math.min(...samples('cord-twitch', STANDARD, (p) => p.late)) < -0.3, 'the hanging coil swings back further');
  // Tugs: the pull crossing 0.4 on its way up.
  const tugs = (list) => list.filter((v, i) => i > 0 && v >= 0.4 && list[i - 1] < 0.4).length;
  assert.equal(tugs(pull), 2);
  const gentle = samples('cord-twitch', GENTLE, (p) => p.pull);
  assert.equal(tugs(gentle), 1);
  assert.ok(max(gentle) <= 0.6 + 1e-9);
  assert.ok(max(samples('cord-twitch', GENTLE, (p) => p.hop)) < max(samples('cord-twitch', STANDARD, (p) => p.hop)));
  // Reduced motion: no hop, never past rest, no faster than a third of the size per 500 ms.
  const slide = samples('cord-twitch', REDUCED, (p) => p);
  assert.ok(slide.every((p) => p.hop === 0 && p.pull >= 0 && p.late === p.pull));
  assert.ok(max(slide.map((p) => p.pull)) <= 0.35 + 1e-9);
  const step = max(slide.map((p, i) => (i ? Math.abs(p.pull - slide[i - 1].pull) : 0)));
  assert.ok(step < 0.02, `slow slide, ${step} per 20 ms`);
});

test('an interrupt fades every effect out; the polaroid swaps back under one more dip', () => {
  for (const effect of EFFECTS) {
    const p = effect.plan(STANDARD);
    if (effect.lasting) continue;
    const pose = effect.pose(p.peak, p, 0);
    const lit = pose.opacity ?? pose.mask ?? pose.face ?? pose.lean ?? (pose.swapped ? 1 : 0);
    assert.equal(lit, 0, `${effect.id} at level 0`);
    // cord-twitch: all three axes must reach 0 at level 0.
    if ('pull' in pose) {
      assert.equal(pose.pull, 0, `${effect.id} pull at level 0`);
      assert.equal(pose.late, 0, `${effect.id} late at level 0`);
      assert.equal(pose.hop, 0, `${effect.id} hop at level 0`);
    }
  }
  const p = plan('polaroid', STANDARD);
  const mid = effectById('polaroid').pose(p.peak, p, 0.5);
  assert.ok(mid.lamp < 1 && mid.lamp >= 1 - DIP_DEPTH);
});

test('no effect sound uses the stingers bus, and the cue map points into the registry', () => {
  assert.ok(HAUNT_CUE_IDS.length >= 6);
  for (const [id, entry] of Object.entries(HAUNT_CUES)) {
    assert.equal(entry, CUES[id], id);
    assert.ok(['foley', 'ambience'].includes(entry.bus), `${id} on ${entry.bus}`);
    assert.ok(entry.gain <= 0.25, `${id} is quiet`);
    assert.ok(!entry.loop, `${id} is a one-shot`);
  }
});
test('pumpkin flame: lean peaks at 1, all variants start and end at rest', () => {
  // All three variants start and end at zero.
  for (const s of [STANDARD, GENTLE, REDUCED]) {
    const p = plan('pumpkin-flame', s);
    const start = effectById('pumpkin-flame').pose(0, p, 1);
    const end = effectById('pumpkin-flame').pose(p.duration, p, 1);
    assert.equal(start.lean, 0, `${p.variant} lean at 0`);
    assert.equal(start.sway, 0, `${p.variant} sway at 0`);
    assert.equal(start.glow, 0, `${p.variant} glow at 0`);
    assert.ok(Math.abs(end.lean) < 1e-9, `${p.variant} lean at the end`);
    assert.ok(Math.abs(end.glow) < 1e-9, `${p.variant} glow at the end`);
  }
  // Standard: lean reaches 1 at the peak; Gentle is softer.
  assert.equal(effectById('pumpkin-flame').pose(plan('pumpkin-flame', STANDARD).peak, plan('pumpkin-flame', STANDARD), 1).lean, 1);
  assert.ok(max(samples('pumpkin-flame', GENTLE, (p) => p.lean)) < 1, 'Gentle lean < 1');
  // Reduced motion: lean is always 0 (only the glow drifts).
  assert.ok(samples('pumpkin-flame', REDUCED, (p) => p.lean).every((v) => v === 0), 'calm has no lean');
  // Reduced motion: no sway; Gentle: no sway.
  assert.ok(samples('pumpkin-flame', REDUCED, (p) => p.sway).every((v) => v === 0), 'calm has no sway');
  assert.ok(samples('pumpkin-flame', GENTLE, (p) => p.sway).every((v) => v === 0), 'Gentle has no sway');
  // Standard peak is at 2300 ms (measured frame-mean laptop -9.3%, phone -0.1%;
  // the glow redistributes light, it does not add it).
  assert.equal(plan('pumpkin-flame', STANDARD).peak, 2300);
  assert.deepEqual(plan('pumpkin-flame', STANDARD).cues, [], 'no sound: visuals only');
  assert.deepEqual(plan('pumpkin-flame', GENTLE).cues, [], 'Gentle: no sound');
  assert.deepEqual(plan('pumpkin-flame', REDUCED).cues, [], 'calm: no sound');
});

test('pumpkin flame: glow rise respects the 400 ms rule; glow and lean are 0 at level 0', () => {
  // During the Standard relight (3000–3900 ms), glow must not rise faster
  // than the 400 ms rule: sampled every 20 ms, the per-step increase must
  // stay at or below 20/400 = 0.05 of the full range.
  const e = effectById('pumpkin-flame');
  const p = plan('pumpkin-flame', STANDARD);
  const maxStep = 20 / 400; // 0.05 per 20 ms sample
  let prev = e.pose(p.peak, p, 1).glow;
  for (let t = p.peak + 20; t <= p.duration; t += 20) {
    const g = e.pose(t, p, 1).glow;
    assert.ok(g - prev <= maxStep + 1e-9, `glow rose ${(g - prev).toFixed(4)} at t=${t}, limit ${maxStep}`);
    prev = g;
  }
  // An interrupt (level 0) leaves glow and lean both at 0.
  for (const s of [STANDARD, GENTLE, REDUCED]) {
    const pp = plan('pumpkin-flame', s);
    const faded = e.pose(pp.peak, pp, 0);
    assert.equal(faded.lean, 0, `${pp.variant}: lean 0 at level 0`);
    assert.equal(faded.glow, 0, `${pp.variant}: glow 0 at level 0`);
  }
});

test('pumpkin flame: runs on both quality tiers, idle only, PHONE_READY only', () => {
  assert.deepEqual(effectById('pumpkin-flame').tiers, ['high', 'low']);
  assert.deepEqual(effectById('pumpkin-flame').states, ['PHONE_READY']);
  assert.equal(effectById('pumpkin-flame').trigger, 'idle');
});
