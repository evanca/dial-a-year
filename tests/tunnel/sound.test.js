import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSound, soundUrl, SOUND_FILES, STAND_INS, MUSIC_OFFSET } from '../../src/tunnel/sound.js';
import { statSync } from 'node:fs';
import { createFakeContext } from '../audio/fake-context.js';

const flush = () => new Promise((r) => setTimeout(r, 0));

// The shared fake lacks panner and filter nodes; add them, recording what is set.
function ctxWithFx() {
  const ctx = createFakeContext();
  const make = ctx.createBufferSource;
  ctx.createBufferSource = () => {
    const src = make();
    const start = src.start.bind(src);
    src.start = (t, offset) => { start(t); src.offset = offset; };
    return src;
  };
  const param = () => ({ value: 0, calls: [], setValueAtTime(v, t) { this.calls.push(['set', v, t]); }, linearRampToValueAtTime(v, t) { this.calls.push(['ramp', v, t]); }, exponentialRampToValueAtTime(v, t) { this.calls.push(['exp', v, t]); } });
  ctx.panners = [];
  ctx.filters = [];
  const link = (n) => ({ ...n, kind: n.kind, outputs: [], connect(t) { this.outputs.push(t); return t; } });
  ctx.createStereoPanner = () => { const n = link({ kind: 'panner', pan: param() }); ctx.panners.push(n); return n; };
  ctx.createBiquadFilter = () => { const n = link({ kind: 'filter', frequency: param(), Q: { value: 0 } }); ctx.filters.push(n); return n; };
  return ctx;
}

function setup(opts = {}) {
  const ctx = ctxWithFx();
  const fetched = [];
  globalThis.fetch = (url) => { fetched.push(url); return Promise.resolve({ arrayBuffer: () => Promise.resolve(url) }); };
  let on = true;
  const sound = createSound({ root: '/a/', soundOn: () => on, Context: function () { return ctx; }, ...opts });
  return { ctx, fetched, sound, mute: () => { on = false; } };
}

test('soundUrl: file cues get an encoded path; whispers (text only) and unknown ids get none', () => {
  assert.equal(soundUrl('TUNNEL_CLICK', '/a/'), '/a/sfx/kenney_metallatch.ogg');
  for (const id of ['WHISPER_02', 'WHISPER_05']) assert.equal(soundUrl(id, '/a/'), null, id);
  assert.equal(soundUrl('NOPE', '/a/'), null);
  assert.ok(STAND_INS.every((id) => id in SOUND_FILES));
});

test('unlock needs sound on and a Context; a throwing Context leaves cues silent', async () => {
  const off = createSound({ root: '/a/', soundOn: () => false, Context: function () { throw new Error('x'); } });
  off.unlock();
  const none = createSound({ root: '/a/', Context: undefined });
  none.unlock();
  const boom = createSound({ root: '/a/', Context: function () { throw new Error('no audio'); } });
  boom.unlock();
  await boom.play('TUNNEL_CLICK');
  none.cut();
  none.dispose();
});

test('unlock resumes the context and loads every cue once', async () => {
  const { ctx, fetched, sound } = setup();
  sound.unlock();
  sound.unlock();
  await flush();
  assert.equal(ctx.resumes, 2);
  assert.ok(fetched.length >= Object.keys(SOUND_FILES).length);
  assert.equal(new Set(fetched).size, fetched.length);
});

test('play: nothing when muted, missing file or failed decode', async () => {
  const { ctx, sound, mute } = setup();
  await sound.play('TUNNEL_CLICK'); // before unlock: no context
  sound.unlock();
  await sound.play('NOPE');
  globalThis.fetch = () => Promise.reject(new Error('offline'));
  await sound.play('WHISPER_04');
  mute();
  await sound.play('TUNNEL_CLICK');
  assert.equal(ctx.sources.length, 0);
});

test('play: the music loops from its entry point and fades in', async () => {
  const { ctx, sound } = setup();
  sound.unlock();
  await sound.play('TUNNEL_MUSIC');
  const src = ctx.sources.at(-1);
  assert.equal(src.loop, true);
  assert.equal(src.loopStart, MUSIC_OFFSET);
  assert.equal(src.offset, MUSIC_OFFSET);
  const gain = ctx.gains.at(-1).gain;
  assert.deepEqual(gain.calls[0], ['set', 0, 0]);
  assert.equal(gain.calls[1][0], 'ramp');
});

test('play: each cue has its own treatment', async () => {
  const { ctx, sound } = setup();
  sound.unlock();
  await sound.play('ROOM_STRETCH_CREAK');
  assert.equal(ctx.sources.at(-1).playbackRate.value, 0.6);
  assert.equal(ctx.gains.at(-1).gain.value, 0.5);
  await sound.play('TUNNEL_FINAL_COLLAPSE');
  assert.equal(ctx.gains.at(-1).gain.value, 0.35);
  await sound.play('VORTEX_SUCTION_RISE');
  assert.equal(ctx.gains.at(-1).gain.calls[1][1], 0.45);
  await sound.play('AMB_RAIN_OUT');
  assert.equal(ctx.filters.at(-1).frequency.calls[1][0], 'exp');
  const before = ctx.sources.length;
  await sound.play('WHISPER_02');
  assert.equal(ctx.sources.length, before, 'a whisper has no sound');
  assert.equal(ctx.panners.length, 0);
  await sound.play('TUNNEL_CLICK');
  assert.equal(ctx.sources.at(-1).offset, 0);
});

test('cut and silence stop everything that sounds', async () => {
  const { ctx, sound } = setup();
  sound.unlock();
  sound.cut(); // nothing live: no throw
  await sound.play('TUNNEL_MUSIC');
  await sound.play('TUNNEL_FINAL_COLLAPSE');
  const [music, collapse] = ctx.sources;
  ctx.currentTime = 5;
  sound.cut();
  assert.equal(music.stopped, 5.02);
  assert.equal(collapse.stopped, 5.02);
  await sound.play('TUNNEL_MUSIC');
  ctx.currentTime = 6;
  sound.silence();
  assert.equal(ctx.sources.at(-1).stopped, 6.02);
});

test('dispose closes the context; later calls are inert', async () => {
  const { ctx, sound } = setup();
  sound.unlock();
  sound.dispose();
  assert.equal(ctx.closed, true);
  await sound.play('TUNNEL_CLICK');
  sound.cut();
  sound.dispose();
});

test('the rain-out file stays a short cut, not the 4.5 MB recording', () => {
  const file = new URL(`../../public/assets/audio/${SOUND_FILES.AMB_RAIN_OUT}`, import.meta.url);
  assert.ok(statSync(file).size < 200_000);
});
