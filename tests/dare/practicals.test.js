import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildScene, sceneModule } from '../room/room-in-node.js';
import { DARE_PRACTICALS, createDareStage } from '../../src/scene/dare-stage.js';
import { TIERS } from '../../src/scene/quality.js';
import { installDom } from '../board/fake-dom.js';

// What the dare does to the practicals (lava lamp, CRT, both pumpkins) in
// the real room: glow and light, through the real glow sync.
const { createGlowSync } = await sceneModule('lights.js');
const roomDocument = globalThis.document; // the room's textures need its inert canvas

function dareRoom({ reduced = false } = {}) {
  globalThis.document = roomDocument;
  const { room, lights } = buildScene(TIERS.high);
  const sync = createGlowSync(lights, room);
  const rest = lights.dialGlow.intensity;
  const { doc } = installDom();
  doc.getElementById = () => doc.createElement('section');
  let now = 0;
  let running = [];
  const stage = createDareStage({
    goTo() {},
    lights,
    loop: { request() {}, now: () => now, add: (fn) => running.push(fn) },
    preference: { reduced },
    onRestart() {},
  });
  // Every practical's share of its own rest strength, by its channel.
  function shares() {
    sync();
    return [
      ...room.userData.glow.filter((g) => g.channel === 'dialGlow').map((g) => [g.light, g.material.emissiveIntensity / g.base]),
      ...lights.practicals.map((p) => [p.channel, p.light.intensity / p.base]),
    ];
  }
  return {
    doc, lights, rest, shares,
    pending: () => running.length,
    stage,
    advance(ms) {
      now += ms;
      running = running.filter((fn) => fn(now));
    },
  };
}

function expectAll(shares, value, what) {
  for (const [channel, share] of shares) assert.ok(Math.abs(share - value) < 1e-9, `${what}: ${channel} at ${share}, not ${value}`);
}

test('the practicals dim to 40% for the dare while the dial light goes out', () => {
  const { stage, lights, shares, advance } = dareRoom();
  assert.equal(DARE_PRACTICALS, 0.4);
  assert.deepEqual([...new Set(shares().map(([c]) => c))].sort(), ['crt', 'lava', 'pumpkins'], 'every practical is checked');
  expectAll(shares(), 1, 'before');
  stage.wordsShown();
  let last = 1;
  for (let ms = 0; ms < 800; ms += 50) {
    advance(50);
    const [[, share]] = shares();
    assert.ok(share <= last && share >= DARE_PRACTICALS, `gentle: ${share} after ${last}`);
    last = share;
  }
  expectAll(shares(), DARE_PRACTICALS, 'dare');
  assert.equal(lights.dialGlow.intensity, 0, 'the dial light is out');
  stage.dareShown();
  advance(800);
  expectAll(shares(), DARE_PRACTICALS, 'C02 up, or back from the coward branch');
});

test('they come back to rest with the dial light, 800 ms after dialReady, and then follow it as before', () => {
  const { stage, lights, rest, shares, advance } = dareRoom();
  stage.wordsShown();
  advance(800);
  stage.dialReady();
  advance(799);
  assert.ok(shares().every(([, s]) => s < 1 && s > 0.99), 'still rising');
  advance(1);
  expectAll(shares(), 1, 'back');
  assert.equal(lights.dialGlow.intensity, rest);
  lights.dialGlow.intensity = rest * 0.25; // a phone reaction's sag
  expectAll(shares(), 0.25, 'a phone reaction');
});

test('an object that is off stays at 0 through the dare and the return', () => {
  const { stage, lights, shares, advance } = dareRoom();
  Object.assign(lights.levels, { lava: 0, crt: 0, pumpkins: 0 });
  expectAll(shares(), 0, 'off');
  stage.wordsShown();
  advance(400);
  expectAll(shares(), 0, 'dimming');
  advance(400);
  expectAll(shares(), 0, 'dare');
  stage.dialReady();
  advance(400);
  expectAll(shares(), 0, 'returning');
  advance(400);
  expectAll(shares(), 0, 'rest');
});

test('reduced motion: 40% and rest at once, no fade', () => {
  const { stage, shares, pending } = dareRoom({ reduced: true });
  stage.wordsShown();
  expectAll(shares(), DARE_PRACTICALS, 'dare');
  stage.dialReady();
  expectAll(shares(), 1, 'back');
  assert.equal(pending(), 0, 'nothing was animated');
});

test('Leave the Room hands S01 a room whose practicals go fully dark', () => {
  const { doc, stage, lights, shares, advance } = dareRoom();
  stage.wordsShown();
  advance(800);
  stage.leave();
  expectAll(shares(), DARE_PRACTICALS, 'held until the black has fallen');
  doc.running.at(-1).finish();
  lights.dialGlow.intensity = 0; // S01's IN_BLACK
  expectAll(shares(), 0, 'S01 in black');
});
