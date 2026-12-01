// S09's media-element lines duck the room on the page's director, as the
// call's lines do: room ambience and music step back under each spoken line,
// and the board's music bed with them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIALOGUE_DUCK, dbToGain } from '../../src/audio/ducks.js';
import { createExperience } from '../../src/experience/controller.js';
import { createTimeline } from '../../src/motion/index.js';
import { createExitScene } from '../../src/exit/scene.js';
import { createExitSound } from '../../src/exit/sound.js';
import { duckRig, near } from '../audio/duck-rig.js';

const LINES = ['OP_STAY_02', 'OP_REDIAL_02', 'OP_LEAVE_02'];

function setup(options) {
  const rig = duckRig(options);
  const bed = { calls: [], duck: (on) => bed.calls.push(on) };
  const sound = createExitSound({ settings: rig.settings, root: '/a/', mix: rig.director, music: bed, createAudio: rig.createAudio });
  const ducked = () => ({ ambience: rig.director.ducked('ambience'), music: rig.director.ducked('music') });
  return { ...rig, sound, bed, ducked };
}

const DOWN = { ambience: dbToGain(DIALOGUE_DUCK.buses.ambience), music: dbToGain(DIALOGUE_DUCK.buses.music) };
const isDown = (d) => near(d.ambience, DOWN.ambience) && near(d.music, DOWN.music);

test('each S09 line ducks room ambience −10 dB and music −8 dB while it speaks, then the room recovers', () => {
  for (const id of LINES) {
    const t = setup();
    t.context.currentTime = 5;
    t.sound.play(id);
    assert.ok(isDown(t.ducked()), `${id}: ${JSON.stringify(t.ducked())}`);
    assert.ok(near(t.ramps('ambience').at(-1)[1], 5.08), `${id}: 80 ms attack`);
    assert.equal(t.director.ducked('voice'), 1, id);
    assert.deepEqual(t.bed.calls, [true], `${id}: the board's bed steps back`);
    t.context.currentTime = 8;
    t.made.at(-1).emit('ended');
    assert.deepEqual(t.ducked(), { ambience: 1, music: 1 }, id);
    assert.deepEqual(t.ramps('ambience').at(-1), [1, 8.3], `${id}: 300 ms release`);
    assert.deepEqual(t.bed.calls, [true, false], id);
  }
});

test('the hang-up, disconnect and ring never duck the room', () => {
  const t = setup();
  for (const id of ['SFX_HANGUP_01', 'SFX_DISCONNECT_01', 'SFX_RING_FINAL_01']) t.sound.play(id);
  assert.deepEqual(t.ducked(), { ambience: 1, music: 1 });
  assert.deepEqual(t.bed.calls, []);
});

test('a line cut by the next holds the duck through the cut; a click under a line does not lift it', () => {
  const t = setup();
  t.sound.play('OP_STAY_02');
  t.sound.play('OP_LEAVE_02');
  t.sound.play('SFX_HANGUP_01');
  t.made[0].emit('ended'); // the cut line's late event changes nothing
  assert.ok(isDown(t.ducked()));
  assert.equal(t.ramps('ambience').length, 1, 'one ramp down, none up between lines');
  t.sound.stop();
  assert.deepEqual(t.ducked(), { ambience: 1, music: 1 });
});

test('a line that fails to play lets the duck go', async () => {
  const t = setup();
  const audio = t.sound.play('OP_STAY_02');
  audio.emit('error');
  assert.deepEqual(t.ducked(), { ambience: 1, music: 1 });
});

test('overlapping ducks do not stack: under a deeper hush the line changes nothing', () => {
  const t = setup();
  t.director.duck('preSilence', { buses: { ambience: -30 } });
  t.sound.play('OP_LEAVE_02');
  assert.ok(near(t.director.ducked('ambience'), dbToGain(-30)));
  t.made.at(-1).emit('ended');
  assert.ok(near(t.director.ducked('ambience'), dbToGain(-30)), 'the hush still holds');
});

test('muted: no line plays or ducks, muting mid-line lets the duck go, and the master stays at 0', () => {
  const t = setup({ muted: true });
  assert.equal(t.sound.play('OP_LEAVE_02'), null);
  assert.deepEqual(t.ducked(), { ambience: 1, music: 1 });
  assert.deepEqual(t.bed.calls, []);
  const u = setup();
  u.sound.play('OP_LEAVE_02');
  u.settings.set({ muted: true });
  assert.deepEqual(u.ducked(), { ambience: 1, music: 1 });
  assert.equal(u.director.master.gain.value, 0);
  assert.equal(u.made[0].paused, true);
});

test('dispose lifts the duck', () => {
  const t = setup();
  t.sound.play('OP_REDIAL_02');
  t.sound.dispose();
  assert.deepEqual(t.ducked(), { ambience: 1, music: 1 });
});

// Skip during Leave goes to the fade; as with the call's Skip it never
// cuts the line, so the duck stays with the line and lifts when it ends.
test('Skip during Leave: the duck holds under the line and lifts when it ends', () => {
  const t = setup();
  let now = 0;
  const frames = new Set();
  const clock = { now: () => now, add: (fn) => frames.add(fn) };
  const to = (ms) => {
    while (now < ms) {
      now = Math.min(ms, now + 16);
      for (const fn of [...frames]) if (!fn(now)) frames.delete(fn);
    }
  };
  const listeners = new Map();
  const input = {
    addEventListener: (type, fn) => listeners.set(type, [...(listeners.get(type) ?? []), fn]),
    removeEventListener: (type, fn) => listeners.set(type, (listeners.get(type) ?? []).filter((f) => f !== fn)),
  };
  const experience = createExperience();
  for (const type of ['ENTER', 'SKIP', 'YES']) experience.send({ type });
  let dialog = null;
  const stage = new Proxy({}, { get: () => () => {} });
  const scene = createExitScene({
    experience, timeline: createTimeline(), clock, stage, sound: t.sound, settings: t.settings, input,
    mount: (props) => (dialog = props),
  });
  scene.open();
  dialog.onChoice('LEAVE');
  to(100);
  assert.ok(isDown(t.ducked()), 'down under OP_LEAVE_01');
  listeners.get('keydown').forEach((fn) => fn({ type: 'keydown', key: 'Escape' }));
  to(1200);
  assert.equal(experience.state.name !== 'EXIT_PROMPT', true, 'Skip reached the entrance');
  assert.ok(isDown(t.ducked()), 'the line plays on, so the duck holds');
  t.made.find((a) => a.src.includes('voice/')).emit('ended');
  assert.deepEqual(t.ducked(), { ambience: 1, music: 1 });
});
