import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUSES, BASE_LEVELS, mixLevels } from '../../src/audio/mix.js';

const mix = (over = {}) => mixLevels({ active: new Set(), volume: 1, soundOn: true, intensity: 'standard', ...over });

test('six buses, each at its base level when nothing special plays', () => {
  assert.deepEqual(BUSES, ['ambience', 'foley', 'voice', 'music', 'stingers', 'historicalMedia']);
  assert.deepEqual(mix().buses, BASE_LEVELS);
  assert.equal(mix().master, 1);
});

test('master follows the user volume and is zero when sound is off', () => {
  assert.equal(mix({ volume: 0.4 }).master, 0.4);
  assert.equal(mix({ soundOn: false }).master, 0);
  assert.equal(mix({ volume: 3 }).master, 1, 'volume is clamped');
  assert.equal(mix({ volume: -1 }).master, 0);
  assert.equal(mix({ volume: Number.NaN }).master, 0);
});

test('a voice line pauses music and ducks ambience', () => {
  const { buses } = mix({ active: new Set(['voice']) });
  assert.equal(buses.music, 0);
  assert.ok(buses.ambience > 0 && buses.ambience < BASE_LEVELS.ambience / 2);
  assert.equal(buses.voice, BASE_LEVELS.voice);
  assert.equal(buses.foley, BASE_LEVELS.foley);
});

test('a history clip pauses music, voice and stingers and ducks the room', () => {
  const { buses } = mix({ active: new Set(['historicalMedia', 'voice']) });
  assert.equal(buses.music, 0);
  assert.equal(buses.voice, 0);
  assert.equal(buses.stingers, 0);
  assert.ok(buses.ambience < BASE_LEVELS.ambience / 2);
  assert.ok(buses.foley < BASE_LEVELS.foley / 2);
  assert.equal(buses.historicalMedia, BASE_LEVELS.historicalMedia);
});

test('Gentle lowers stingers and changes nothing else', () => {
  const gentle = mix({ intensity: 'gentle' }).buses;
  assert.ok(gentle.stingers < BASE_LEVELS.stingers);
  for (const bus of BUSES.filter((b) => b !== 'stingers')) assert.equal(gentle[bus], BASE_LEVELS[bus], bus);
});

test('no bus ever goes above 1, so nothing is louder than the user level', () => {
  for (const intensity of ['standard', 'gentle', 'muted']) {
    for (const active of [[], ['voice'], ['historicalMedia'], BUSES]) {
      const { buses } = mix({ intensity, active: new Set(active) });
      for (const bus of BUSES) assert.ok(buses[bus] >= 0 && buses[bus] <= 1, `${intensity} ${active} ${bus}`);
    }
  }
});
