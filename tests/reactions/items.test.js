import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, ITEM_IDS, COOLDOWN_MS } from '../../src/reactions/items/catalog.js';
import { ITEM_CHANNELS } from '../../src/reactions/items/channels.js';
import { ITEM_REACTIONS, variantsOf, variantDuration } from '../../src/reactions/items/reactions.js';
import { itemFrameRise, FRAME_RISE_LIMIT, ITEM_WEIGHTS } from '../../src/reactions/items/brightness.js';
import { ITEM_CUE_IDS } from '../../src/reactions/items/sound-cues.js';
import { CUES } from '../../src/audio/cues.js';

// The room item reactions as data: one per item, 1–3 s, a calm
// variant that only changes light, flickers under 3 a second and every
// frame under the brightness limit.

// Channels that move something; the rest change light or colour only.
const MOTION = ['pumpkinGrin', 'lavaFreeze', 'lavaSink', 'lampLean', 'curtainTwitch', 'noteShiver', 'bookSlide', 'ghostTurn', 'candyRattle', 'candyRoll'];
// Channels that brighten or dim the frame, where a flicker could flash.
const LIGHT = ['pumpkinGlow', 'lavaGlow', 'tvGlow', 'lampLevel', 'roomShade', 'shelfGlow'];
const STEP_MS = 10;

const sampleAll = (variant, t) => Object.fromEntries(Object.entries(variant.tracks).map(([name, track]) => [name, track.sample(t)]));

// Direction changes of a channel that swing it by more than `min` (a flash
// is a pair of them), each with its time.
function swings(track, min = 0.15) {
  const turns = [];
  let anchor = track.sample(0);
  let direction = 0;
  for (let t = STEP_MS; t <= track.duration; t += STEP_MS) {
    const v = track.sample(t);
    const d = Math.sign(v - anchor);
    if (d !== 0 && d !== direction && Math.abs(v - anchor) >= min) {
      if (direction !== 0) turns.push(t);
      direction = d;
      anchor = v;
    } else if ((direction > 0 && v > anchor) || (direction < 0 && v < anchor)) {
      anchor = v;
    }
  }
  return turns;
}

test('every item has a name, both announcements and a reaction; the list matches', () => {
  assert.equal(ITEMS.length, 9);
  assert.deepEqual([...ITEM_IDS].sort(), Object.keys(ITEM_REACTIONS).sort());
  for (const item of ITEMS) {
    assert.ok(item.name && item.say && item.calm, item.id);
    assert.notEqual(item.say, item.calm, item.id);
    assert.equal(ITEM_REACTIONS[item.id].id, item.id);
  }
});

test('every variant lasts 1–3 s, inside the cooldown', () => {
  for (const reaction of Object.values(ITEM_REACTIONS)) {
    for (const [name, variant] of variantsOf(reaction)) {
      const ms = variantDuration(variant);
      assert.ok(ms >= 1000 && ms <= 3000, `${reaction.id} ${name}: ${ms} ms`);
      assert.ok(ms < COOLDOWN_MS, `${reaction.id} ${name}`);
    }
  }
});

test('every track drives a known channel, starts at rest and ends at rest', () => {
  for (const reaction of Object.values(ITEM_REACTIONS)) {
    for (const [name, variant] of variantsOf(reaction)) {
      for (const [channel, track] of Object.entries(variant.tracks)) {
        assert.ok(channel in ITEM_CHANNELS, `${reaction.id} ${name}: ${channel}`);
        assert.ok(Math.abs(track.sample(0) - ITEM_CHANNELS[channel]) < 1e-9, `${reaction.id} ${name}: ${channel} starts off rest`);
        assert.ok(Math.abs(track.sample(track.duration) - ITEM_CHANNELS[channel]) < 1e-9, `${reaction.id} ${name}: ${channel} ends off rest`);
      }
    }
  }
});

test('the items never share a channel, so two can react at once', () => {
  const owner = {};
  for (const reaction of Object.values(ITEM_REACTIONS)) {
    for (const [, variant] of variantsOf(reaction)) {
      for (const channel of Object.keys(variant.tracks)) {
        assert.ok(!owner[channel] || owner[channel] === reaction.id, `${channel}: ${owner[channel]} and ${reaction.id}`);
        owner[channel] = reaction.id;
      }
    }
  }
});

test('reduced motion: every item has a calm variant that changes light only', () => {
  for (const reaction of Object.values(ITEM_REACTIONS)) {
    assert.ok(reaction.reduced, `${reaction.id} has no reduced variant`);
    const channels = Object.keys(reaction.reduced.tracks);
    assert.ok(channels.length > 0, reaction.id);
    for (const channel of channels) assert.ok(!MOTION.includes(channel), `${reaction.id} moves ${channel} in reduced motion`);
  }
});

test('calm variants never flicker; full ones at most 3 flashes in any second', () => {
  for (const reaction of Object.values(ITEM_REACTIONS)) {
    for (const [name, variant] of variantsOf(reaction)) {
      for (const [channel, track] of Object.entries(variant.tracks)) {
        if (!LIGHT.includes(channel)) continue;
        const turns = swings(track);
        if (name !== 'standard') {
          assert.ok(turns.length <= 1, `${reaction.id} ${name}: ${channel} flickers (${turns.length} turns)`);
          continue;
        }
        // The detector sees the flickers that are there.
        if (channel === 'pumpkinGlow' || channel === 'lampLevel') assert.ok(turns.length >= 3, `${reaction.id}: ${turns.length} turns`);
        // A flash is a pair of opposing changes: 3 flashes are 6 turns.
        for (const t of turns) {
          const inSecond = turns.filter((u) => u >= t && u < t + 1000).length;
          assert.ok(inSecond <= 6, `${reaction.id}: ${channel} has ${inSecond} turns in the second from ${t} ms`);
        }
      }
    }
  }
  // Gentle plays the calm variant for every item that flickers.
  for (const id of ['pumpkin', 'lamp', 'tv']) assert.equal(ITEM_REACTIONS[id].gentle, ITEM_REACTIONS[id].reduced, id);
});

test('no frame of any variant, nor all nine at their brightest at once, is more than 10% brighter than rest', () => {
  // Items never share a channel, so started at any offsets their rises add:
  // the worst case is every item's own brightest frame at once.
  let worstTogether = 0;
  for (const reaction of Object.values(ITEM_REACTIONS)) {
    let worst = 0;
    for (const [name, variant] of variantsOf(reaction)) {
      for (let t = 0; t <= 3000; t += STEP_MS) {
        const rise = itemFrameRise(sampleAll(variant, t));
        assert.ok(rise <= FRAME_RISE_LIMIT, `${reaction.id} ${name} at ${t} ms: ${rise}`);
        worst = Math.max(worst, rise);
      }
    }
    worstTogether += worst;
  }
  assert.ok(worstTogether <= FRAME_RISE_LIMIT, `all at once: ${worstTogether}`);
  // Only the channels with a weight can add light.
  assert.deepEqual(Object.keys(ITEM_WEIGHTS).sort(), ['handprint', 'pumpkinGlow', 'tvGlow']);
});

test('the bound covers the Chrome measurement: glow 1.35 with the wider grin gave +7.7%', () => {
  assert.ok(itemFrameRise({ pumpkinGlow: 1.35, pumpkinGrin: 1 }) >= 0.077);
  assert.ok(itemFrameRise({ tvGlow: 1.56 }) >= 0.002);
  assert.equal(itemFrameRise({ pumpkinGlow: 0.2, tvGlow: 0.5, handprint: 0 }), 0, 'dimming adds nothing');
});

test('every reaction plays one cue from the registry as it starts, on foley or ambience', () => {
  for (const reaction of Object.values(ITEM_REACTIONS)) {
    for (const [name, variant] of variantsOf(reaction)) {
      assert.equal(variant.cues.length, 1, `${reaction.id} ${name}`);
      for (const cue of variant.cues) {
        assert.equal(cue.at, 0, `${reaction.id} ${name}: ${cue.id}`);
        assert.ok(['foley', 'ambience'].includes(CUES[cue.id]?.bus), `${cue.id} on ${CUES[cue.id]?.bus}`);
      }
    }
  }
  assert.equal(ITEM_CUE_IDS.length, 9);
});
