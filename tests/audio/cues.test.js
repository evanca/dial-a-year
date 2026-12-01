import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { CUES, cueFile, cueFiles, cueLevel, cueUrl, missingCues, standInCues } from '../../src/audio/cues.js';
import { BASE_LEVELS, BUSES } from '../../src/audio/mix.js';
import { VOICE_FILES, VOICE_POOLS } from '../../src/audio/voice-cues.js';
import { tunnelCues } from '../../src/tunnel/sequence.js';
import * as callTiming from '../../src/call/timing.js';
import { CALL_SFX_FILES } from '../../src/call/sound-cues.js';
import { COWARD_CUES, YES_CUES, wordsCues } from '../../src/dare/timing.js';
import { DARE_SOUNDS } from '../../src/dare/sound-cues.js';
import { BOARD_MUSIC } from '../../src/board/music.js';
import { HAUNT_CUE_IDS } from '../../src/haunts/sound-cues.js';
import { ITEM_CUE_IDS, ITEM_CUES } from '../../src/reactions/items/sound-cues.js';
import { entranceCues } from '../../src/entrance/timing.js';
import { ENTRANCE_SOUNDS } from '../../src/entrance/sound-cues.js';
import { leaveCues, REDIAL_CUES, skipCues, STAY_CUES } from '../../src/exit/timing.js';
import { EXIT_SOUND_FILES } from '../../src/exit/voice-cues.js';
import { REACTIONS } from '../../src/reactions/phone.js';
import { DIAL_VOICES, ROOM_CUES } from '../../src/scene/ratchet-sound.js';
import { LIGHTNING_CUES } from '../../src/scene/lightning-entry.js';

const AUDIO = join(import.meta.dirname, '../../public/assets/audio');
// The whispers are text only (no voice since 2026-11-23), so not sound cues.
const SOUND_ID = /^(SFX_|OP_|AIR_|amb\/|sfx\/|horror\/|music\/)/;

// Every `cues` list in a reaction, its reduced and gentle variants included.
function reactionCues(node, out = []) {
  if (Array.isArray(node?.cues)) out.push(...node.cues);
  for (const value of Object.values(node ?? {})) if (value && typeof value === 'object' && !Array.isArray(value)) reactionCues(value, out);
  return out;
}

// Every sound cue ID the game fires: the scene timelines, the reactions,
// and the cues scenes play directly (the heartbeat loop, the dial, the panel).
function firedIds() {
  const lists = [
    entranceCues(false), entranceCues(true), wordsCues({ steps: [], settled: 0 }), YES_CUES, COWARD_CUES,
    callTiming.WARNING_CUES, callTiming.SCARED_CUES, callTiming.CONNECT_CUES, callTiming.QUESTION_CUES,
    callTiming.WRONG_CUES, callTiming.chosenCues(), callTiming.continueCues(false), callTiming.continueCues(true),
    leaveCues(false), leaveCues(true), skipCues(false), STAY_CUES, REDIAL_CUES, tunnelCues(), tunnelCues({ reduced: true }),
    reactionCues(REACTIONS),
  ];
  // Played straight from code, not from a timeline: the heartbeat loop, the
  // dial's lines and mechanism, the panel's paper and the board's bed.
  const direct = [
    'SFX_HEARTBEAT_01', 'OP_CALL_01', 'OP_REPEAT_01', 'OP_DIGITS_01', 'OP_OLD_01', 'OP_CURRENT_01', 'OP_FUTURE_01', ...DIAL_VOICES, ...Object.keys(ROOM_CUES), ...Object.keys(LIGHTNING_CUES), BOARD_MUSIC,
    'sfx/paper_card_lift', 'sfx/paper_card_close', 'sfx/paper_page_flip',
  ];
  const ids = [...lists.flat().map((c) => c.id), ...direct, ...HAUNT_CUE_IDS, ...ITEM_CUE_IDS].filter((id) => SOUND_ID.test(id));
  // A voice slot plays one of its takes, so its takes are fired too.
  return new Set([...ids, ...ids.flatMap((id) => VOICE_POOLS[id] ?? [])]);
}

test('every sound cue the game fires is in the registry', () => {
  const fired = firedIds();
  assert.ok(fired.size > 50, `found ${fired.size}`);
  for (const id of fired) assert.ok(id in CUES, `${id} is not in src/audio/cues.js`);
});

test('no whisper is a sound cue: they have no voice', () => {
  assert.deepEqual(Object.keys(CUES).filter((id) => id.startsWith('WHISPER_')), []);
});

test('every registry cue is fired somewhere, or is a designed cue still waiting for a file', () => {
  const fired = firedIds();
  // Designed but not fired here: the tunnel plays its own music.
  const unfired = ['music/time_tunnel_retro_cosmic'];
  for (const id of Object.keys(CUES)) assert.ok(fired.has(id) || unfired.includes(id), `${id} is never fired`);
});

test('every file the registry points to exists on disk', () => {
  for (const id of Object.keys(CUES)) {
    for (const file of cueFiles(id)) assert.ok(existsSync(join(AUDIO, file)), `${id}: ${file}`);
  }
});

test('the scene maps point into the registry, so no cue is defined twice', () => {
  for (const [id, entry] of Object.entries({ ...ENTRANCE_SOUNDS, ...DARE_SOUNDS, ...ROOM_CUES, ...LIGHTNING_CUES, ...ITEM_CUES })) assert.equal(entry, CUES[id], id);
  for (const [id, file] of Object.entries({ ...CALL_SFX_FILES, ...EXIT_SOUND_FILES })) assert.equal(file, cueFile(id), id);
  for (const [id, file] of Object.entries(VOICE_FILES)) assert.equal(cueFile(id), file && `voice/${file}`, id);
});

test('the cues with no file yet are exactly these four, and give no URL', () => {
  const missing = ['sfx/desk_nail_tick', 'sfx/glass_finger_squeak', 'sfx/lava_lamp_gloop', 'horror/phone_ominous_click'];
  assert.deepEqual(missingCues(), missing);
  for (const id of missing) assert.equal(cueUrl(id, '/a/'), null);
  assert.throws(() => cueFile('SFX_NOPE'), /unknown sound cue/);
  // The near-silence is a duck alone: no file, not missing one.
  assert.equal(cueUrl('SFX_PRE_SILENCE_01', '/a/'), null);
  assert.ok(CUES.SFX_PRE_SILENCE_01.duck);
});

test('every sound cue the game fires plays an existing file, the mix duck aside', () => {
  // SFX_PRE_SILENCE_01 is a duck by design, never a file. The haunting
  // details have four cues without files of their own yet.
  const silent = ['SFX_PRE_SILENCE_01', 'sfx/desk_nail_tick', 'sfx/glass_finger_squeak', 'sfx/lava_lamp_gloop', 'horror/phone_ominous_click'];
  for (const id of firedIds()) {
    if (CUES[id]?.bus === 'voice' || silent.includes(id)) continue;
    const files = cueFiles(id);
    assert.ok(files.length > 0, `${id} has no file`);
    for (const file of files) assert.ok(existsSync(join(AUDIO, file)), `${id}: ${file}`);
  }
});

test('stand-ins are flagged and say what they stand in for', () => {
  const ids = standInCues();
  assert.deepEqual(ids, [
    'amb/room_air_and_dust', 'sfx/phone_receiver_settle', 'amb/near_silent_tension', 'SFX_HUM_CUT_01',
    'sfx/pumpkin_candle_flare', 'sfx/lava_wax_sink', 'sfx/curtain_rustle', 'sfx/candy_rattle',
  ]);
  for (const id of ids) {
    assert.equal(CUES[id].standIn, true, id);
    assert.match(CUES[id].note, /^target: /, id);
    assert.ok(cueFile(id), id);
  }
  // Only stand-ins are flagged, and a rate stays a gentle reshaping.
  for (const [id, entry] of Object.entries(CUES)) {
    if (!ids.includes(id)) assert.equal(entry.standIn, undefined, id);
    if (entry.rate !== undefined) assert.ok(entry.rate >= 0.5 && entry.rate <= 2, `${id}: rate ${entry.rate}`);
  }
});

test('URLs escape each segment; pools go round one file per play', () => {
  assert.equal(cueUrl('OP_REDIAL_02', '/a/'), '/a/voice/operator/gemini_Another%20one%20You%20are%20hungry.mp3');
  const clicks = [0, 1, 2, 3, 4].map((n) => cueFile('sfx/dial_return_click', n));
  assert.deepEqual(clicks, [1, 2, 3, 4, 1].map((n) => `sfx/freesound_dial-return-click-0${n}.ogg`));
});

test('every cue sits on a known layer at a conservative level; music beds loop and fade', () => {
  for (const [id, { bus, gain }] of Object.entries(CUES)) {
    assert.ok(BUSES.includes(bus), `${id}: ${bus}`);
    assert.ok(gain >= 0 && gain <= 1, `${id}: ${gain}`);
    if (bus !== 'voice') assert.ok(gain <= 0.5, `${id} is loud: ${gain}`);
    if (bus === 'music') {
      assert.ok(id.startsWith('music/') && CUES[id].loop, id);
      assert.ok(CUES[id].fadeIn > 0 && CUES[id].fadeOut > 0, id);
    }
  }
});

test('the layer gains apply: level = volume × layer × cue; Gentle halves stingers; mute is 0 for every cue', () => {
  assert.equal(cueLevel('SFX_HANGUP_01'), BASE_LEVELS.foley * CUES.SFX_HANGUP_01.gain);
  assert.equal(cueLevel('OP_LEAVE_01'), BASE_LEVELS.voice);
  const thunder = cueLevel('SFX_THUNDER_01');
  assert.equal(thunder, BASE_LEVELS.stingers * CUES.SFX_THUNDER_01.gain);
  assert.equal(cueLevel('SFX_THUNDER_01', { intensity: 'gentle' }), thunder * 0.5);
  assert.equal(cueLevel('SFX_HANGUP_01', { volume: 0.5 }), cueLevel('SFX_HANGUP_01') * 0.5);
  for (const id of Object.keys(CUES)) assert.equal(cueLevel(id, { soundOn: false }), 0, id);
});

test('every audio file on disk is listed in assets/licenses.md', () => {
  const licenses = readFileSync(join(import.meta.dirname, '../../assets/licenses.md'), 'utf8');
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]));
  const files = walk(AUDIO).filter((f) => !f.endsWith('.DS_Store')).map((f) => relative(AUDIO, f));
  assert.ok(files.length >= 50, `found ${files.length}`);
  for (const file of files) assert.ok(licenses.includes(file), `${file} has no licence row`);
});
