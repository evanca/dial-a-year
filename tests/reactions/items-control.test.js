import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createItemControl, isRoomIdle, itemsOn } from '../../src/reactions/items/control.js';
import { ITEMS, ITEM_IDS, COOLDOWN_MS, itemById } from '../../src/reactions/items/catalog.js';
import { ITEM_REACTIONS } from '../../src/reactions/items/reactions.js';
import { createReactionPlayer } from '../../src/motion/index.js';
import { ITEM_CHANNELS } from '../../src/reactions/items/channels.js';
import { STATES } from '../../src/experience/machine.js';

// The rules every room item reaction obeys: the cooldown, items off
// outside the idle room, one announcement per reaction, reduced motion.

function rig({ reduced = false, gentle = false, on = true } = {}) {
  let now = 1000;
  const said = [];
  const cues = [];
  const values = {};
  const channels = Object.fromEntries(Object.entries(ITEM_CHANNELS).map(([name, rest]) => [name, { rest, set: (v) => (values[name] = v) }]));
  const player = createReactionPlayer({ channels, preference: { reduced }, intensity: () => (gentle ? 'gentle' : 'normal') });
  const state = { on };
  const control = createItemControl({
    clock: () => now,
    enabled: () => state.on,
    play: (reaction) => player.play(reaction, { now }),
    announce: (text) => said.push(text),
    cue: (id) => cues.push(id),
  });
  return {
    control, said, cues, values, state, player,
    advance(ms) {
      now += ms;
      player.update(now);
    },
  };
}

test('a click plays the item, says what happened once and plays its cue', () => {
  const { control, said, cues } = rig();
  assert.deepEqual(control.activate('pumpkin'), { played: true, id: 'pumpkin', calm: false });
  assert.deepEqual(said, [itemById('pumpkin').say]);
  assert.deepEqual(cues, ['sfx/pumpkin_candle_flare']);
});

test('cooldown: a second click within it does nothing at all, then the item reacts again', () => {
  const { control, said, cues, advance } = rig();
  control.activate('ghost');
  advance(COOLDOWN_MS - 1);
  assert.deepEqual(control.activate('ghost'), { played: false, id: 'ghost', reason: 'cooldown' });
  assert.equal(control.ready('ghost'), false);
  assert.equal(said.length, 1, 'no second announcement');
  assert.equal(cues.length, 1, 'no second sound');
  advance(1);
  assert.equal(control.ready('ghost'), true);
  assert.equal(control.activate('ghost').played, true);
  assert.equal(said.length, 2);
});

test('rapid clicks on many items: each reacts once, and each cooldown is its own', () => {
  const { control, said, advance } = rig();
  for (let round = 0; round < 5; round++) {
    for (const id of ITEM_IDS) control.activate(id);
    advance(50);
  }
  assert.equal(said.length, ITEM_IDS.length, 'one announcement per item');
  assert.deepEqual(said, ITEMS.map((item) => item.say));
});

test('items are off: nothing plays, nothing is said, and no cooldown starts', () => {
  const { control, said, cues, state, values } = rig({ on: false });
  assert.deepEqual(control.activate('lamp'), { played: false, id: 'lamp', reason: 'off' });
  assert.deepEqual(said, []);
  assert.deepEqual(cues, []);
  assert.deepEqual(values, {});
  state.on = true;
  assert.equal(control.activate('lamp').played, true, 'reacts as soon as items are back on');
});

test('an unknown item is refused', () => {
  assert.deepEqual(rig().control.activate('sofa'), { played: false, id: 'sofa', reason: 'unknown' });
});

test('items are on only in the idle room: never in the call, the tunnel, the board or a dialog state', () => {
  const on = STATES.filter((state) => isRoomIdle(state));
  assert.deepEqual(on, ['PHONE_READY']);
  for (const state of ['CALL_CONNECTING', 'CALLER_PROMPT', 'WRONG_NUMBER', 'CHOSEN_CONFIRMED', 'TIME_TUNNEL', 'YEAR_BOARD', 'FINAL_WARNING']) {
    assert.equal(isRoomIdle(state), false, state);
    assert.equal(isRoomIdle(state, { dare: false }), false, state);
  }
  // A review link with no dare shows the idle room from ENTRY.
  assert.equal(isRoomIdle('ENTRY', { dare: false }), true);
  assert.equal(isRoomIdle('ENTRY'), false, 'the title card');
});

test('items are on only in the room view, with the camera still, no year reaction and no dialog', () => {
  const base = { idle: true, view: 'room' };
  assert.equal(itemsOn(base), true);
  assert.equal(itemsOn({ ...base, idle: false }), false);
  assert.equal(itemsOn({ ...base, view: 'dial' }), false);
  assert.equal(itemsOn({ ...base, moving: true }), false);
  assert.equal(itemsOn({ ...base, busy: true }), false);
  assert.equal(itemsOn({ ...base, dialog: true }), false);
});

test('reduced motion: the calm variant plays, moves nothing, and its own line is said', () => {
  const { control, said, values, advance } = rig({ reduced: true });
  for (const id of ITEM_IDS) assert.equal(control.activate(id).calm, true, id);
  for (let t = 0; t < 3000; t += 16) advance(16);
  const moved = ['lampLean', 'curtainTwitch', 'noteShiver', 'bookSlide', 'ghostTurn', 'candyRattle', 'candyRoll', 'lavaSink', 'lavaFreeze', 'pumpkinGrin'];
  for (const name of moved) assert.ok(!(name in values) || values[name] === ITEM_CHANNELS[name], `${name} moved`);
  assert.deepEqual(said, ITEMS.map((item) => item.calm));
});

test('gentle intensity: the items that flicker play calm; the rest play in full', () => {
  const { control } = rig({ gentle: true });
  assert.equal(control.activate('pumpkin').calm, true);
  assert.equal(control.activate('lamp').calm, true);
  assert.equal(control.activate('tv').calm, true);
  assert.equal(control.activate('books').calm, false);
});

test('a reaction runs its course and leaves every channel at rest', () => {
  const { control, values, advance } = rig();
  for (const id of ITEM_IDS) control.activate(id);
  for (let t = 0; t < 3100; t += 16) advance(16);
  for (const [name, value] of Object.entries(values)) assert.ok(Math.abs(value - ITEM_CHANNELS[name]) < 1e-9, `${name} = ${value}`);
  assert.ok(Object.keys(values).length >= Object.keys(ITEM_REACTIONS).length);
});
