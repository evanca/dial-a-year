import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { COPY } from '../../src/entrance/copy.js';
import { FULL_TIMES, REDUCED_TIMES } from '../../src/entrance/timing.js';
import { button, createFakeDocument, walk } from '../share/fake-dom.js';
import { at, flush, setup, started } from './setup.js';

let doc;
beforeEach(() => (doc = globalThis.document = createFakeDocument()));
afterEach(() => delete globalThis.document);

const HUM = 'audio/ambience/elevenlabs_room-electrical-hum.ogg';
const RAIN = 'audio/ambience/freesound_window-rain-loop.ogg';
const MUSIC = 'audio/music/suno_entering-the-room.ogg';
const LAMP = 'audio/sfx/elevenlabs_lamp-electrical-crackle.ogg';
const CREAK = 'audio/sfx/kenney_creak1.ogg';
const PIN = 'audio/sfx/kenney_pin-press.ogg';
// Stand-ins: the room air is the rain an octave down; the receiver
// settle is the soft hang-up, far under the bed.
const AIR = RAIN;
const SETTLE = 'audio/sfx/kenney_phone-receiver-hangup-soft.ogg';
const source = (t, url) => t.contexts[0].sources.find((s) => s.buffer.from.url === url);
const skipButton = () => button(doc.body, COPY.BTN_GLOBAL_04);

function enter(t, name = COPY.BTN_ENTRY_01) {
  t.scene.showTitle();
  button(doc.body, name).click();
}

test('the page opens on the title card, Enter the Room focused, on black', () => {
  const t = setup();
  t.scene.showTitle();
  assert.equal(t.experience.state.name, 'ENTRY');
  assert.ok(button(doc.body, COPY.BTN_ENTRY_01));
  assert.ok(button(doc.body, COPY.BTN_ENTRY_02));
  assert.equal(doc.activeElement, button(doc.body, COPY.BTN_ENTRY_01));
  assert.deepEqual(t.log.map(([, k]) => k), ['done', 'title']);
  assert.equal(skipButton(), undefined, 'no Skip Intro on the title card');
});

test('Enter the Room: its click starts audio, the hum at once, then quiet rain rises from 400 ms', async () => {
  const t = setup();
  enter(t);
  assert.equal(t.settings.soundOn, true);
  assert.equal(t.contexts.length, 1, 'the first click created the audio context');
  assert.equal(t.experience.state.name, 'ROOM_ENTERING');
  t.loop.advance(FULL_TIMES.rain - 20);
  await flush();
  assert.deepEqual(started(t), [HUM]);
  t.loop.advance(40);
  await flush();
  assert.deepEqual(started(t), [HUM, RAIN]);
  const rain = source(t, RAIN);
  assert.equal(rain.loop, true);
  const level = rain.outputs[0];
  assert.equal(level.outputs[0], t.director.buses.ambience);
  assert.deepEqual(level.gain.calls[0].slice(0, 2), ['set', 0], 'it rises from silence');
  assert.ok(level.gain.value < 0.5, 'quiet ambience');
  t.loop.advance(FULL_TIMES.creak - FULL_TIMES.rain);
  await flush();
  assert.deepEqual(started(t), [HUM, RAIN, AIR, MUSIC, LAMP, CREAK]);
  const music = source(t, MUSIC);
  assert.equal(music.loop, true, 'the music bed loops');
  assert.equal(music.outputs[0].outputs[0], t.director.buses.music);
  assert.deepEqual(music.outputs[0].gain.calls[0].slice(0, 2), ['set', 0], 'and fades in');
  const [, air] = t.contexts[0].sources.filter((s) => s.buffer.from.url === RAIN);
  assert.deepEqual([air.loop, air.playbackRate.value, rain.playbackRate.value], [true, 0.5, 1], 'the air is the rain an octave down');
  t.loop.advance(FULL_TIMES.words);
  await flush();
  assert.deepEqual(started(t), [HUM, RAIN, AIR, MUSIC, LAMP, CREAK, SETTLE, PIN]);
});

test('the room\'s music bed fades out and stops when the dial is ready; the title card stops every loop', async () => {
  const t = setup();
  enter(t);
  t.loop.advance(1000);
  await flush();
  const music = source(t, MUSIC);
  for (const type of ['SKIP', 'YES']) t.experience.send({ type });
  assert.equal(t.experience.state.name, 'PHONE_READY');
  assert.equal(music.outputs[0].gain.calls.at(-1)[1], 0, 'it glides to silence');
  await new Promise((resolve) => setTimeout(resolve, 2100));
  assert.ok(music.stopped !== null && music.stopped !== undefined, 'then stops');
  assert.equal(source(t, RAIN).stopped ?? null, null, 'the room ambience carries on');
  t.scene.showTitle();
  await new Promise((resolve) => setTimeout(resolve, 700));
  for (const s of t.contexts[0].sources.filter((s) => [HUM, RAIN].includes(s.buffer.from.url))) assert.notEqual(s.stopped ?? null, null, s.buffer.from.url);
});

test('Continue Muted: no audio context, no fetch decoded, no sound, the same picture', async () => {
  const t = setup({ savedMuted: false });
  enter(t, COPY.BTN_ENTRY_02);
  assert.equal(t.settings.values.muted, true);
  t.loop.advance(FULL_TIMES.words + 100);
  await flush();
  assert.equal(t.contexts.length, 0, 'no AudioContext was ever created');
  assert.equal(t.director.unlocked, false);
  assert.equal(t.experience.state.name, 'WORDS_APPEARING');
  assert.equal(at(t, 'camera'), 608, 'the camera pass still runs');
});

test('unmuting later starts the rain inside that click, faded in', async () => {
  const t = setup();
  enter(t, COPY.BTN_ENTRY_02);
  t.loop.advance(3000);
  await flush();
  t.settings.set({ muted: false });
  t.director.unlock(); // what the Unmute click does in the page
  await flush();
  await flush();
  assert.deepEqual(started(t), [HUM, RAIN, AIR, MUSIC], 'every loop that had fired, none of the one-shots');
  for (const url of [HUM, RAIN, MUSIC]) assert.deepEqual(source(t, url).outputs[0].gain.calls[0].slice(0, 2), ['set', 0], url);
});

test('a second press on the title card does nothing', () => {
  const t = setup();
  enter(t);
  const muted = button(doc.body, COPY.BTN_ENTRY_02);
  assert.equal(muted.getAttribute('aria-disabled'), 'true');
  muted.click();
  assert.equal(t.settings.values.muted, false, 'still the first choice');
  assert.equal(t.experience.state.name, 'ROOM_ENTERING');
});

test('Skip Intro appears when the establishing shot starts, focused, and stays until S02', () => {
  const t = setup();
  enter(t);
  t.loop.advance(FULL_TIMES.skip - 20);
  assert.equal(skipButton(), undefined);
  assert.equal(at(t, 'camera'), undefined);
  t.loop.advance(40);
  assert.ok(skipButton());
  assert.equal(doc.activeElement, skipButton());
  assert.ok(at(t, 'camera') >= FULL_TIMES.skip, 'shown with the camera start');
  assert.ok(!button(doc.body, COPY.BTN_ENTRY_01), 'the title card has gone');
  t.loop.advance(FULL_TIMES.words - FULL_TIMES.skip - 40);
  assert.ok(skipButton());
  t.loop.advance(40);
  assert.equal(skipButton(), undefined, 'gone at WORDS_APPEARING');
});

test('Skip Intro at 3000 ms jumps to the dare with the room at rest', () => {
  const t = setup();
  enter(t);
  t.loop.advance(3000);
  skipButton().click();
  assert.equal(t.experience.state.name, 'DARE_PROMPT');
  assert.deepEqual(t.handOffs.map(([, info]) => info), [{ skipped: true }]);
  assert.ok(at(t, 'holdFocus') !== undefined, 'focus held, never dropped to <body>');
  assert.equal(skipButton(), undefined);
  // Nothing of the pass fires after a Skip: no reveal, no second hand-off.
  const pictures = t.pictures.length;
  t.loop.advance(FULL_TIMES.words);
  assert.equal(t.pictures.length, pictures, 'no half-risen light is set after it');
  assert.equal(t.handOffs.length, 1);
  assert.equal(t.announced.length, 0);
});

test('Skip brings every loop to its bed level quickly, never a jump', async () => {
  const t = setup();
  enter(t);
  t.loop.advance(700);
  t.keys.press('Escape');
  assert.equal(t.experience.state.name, 'DARE_PROMPT', 'Escape skips too');
  await flush();
  await flush();
  assert.deepEqual(started(t), [HUM, RAIN, AIR, MUSIC]);
  const fade = source(t, RAIN).outputs[0].gain.calls.find(([kind]) => kind === 'target');
  assert.ok(fade[3] <= 0.15, 'a quick glide, not a step');
});

test('Escape does nothing before Skip Intro shows', () => {
  const t = setup();
  enter(t);
  t.loop.advance(300);
  t.keys.press('Escape');
  assert.equal(t.experience.state.name, 'ROOM_ENTERING');
});

test('the full pass: window, practicals, lamp, room at rest, the room described once, then S02', () => {
  const t = setup();
  enter(t);
  t.loop.advance(7000);
  const levelAt = (ms) => t.pictures.find(([time]) => time >= ms)[1];
  assert.equal(levelAt(0).dark, 1, 'starts black');
  const early = levelAt(1000);
  assert.ok(early.window > 0 && early.practicals === 0 && early.lamp === 0, 'the window comes up first');
  const mid = levelAt(2000);
  assert.ok(mid.practicals > 0 && mid.lamp === 0, 'then the practicals');
  assert.ok(levelAt(3000).lamp > 0, 'then the lamp');
  for (const [time, levels] of t.pictures) if (time > 1400) assert.ok(levels.window > 0, `not pure black at ${time}`);
  assert.equal(t.experience.state.name, 'ROOM_ENTERING');
  t.loop.advance(FULL_TIMES.reveal - 7000 + 20);
  assert.equal(t.experience.state.name, 'ROOM_REVEAL');
  assert.deepEqual(t.pictures.at(-1)[1], { dark: 0, window: 1, practicals: 1, lamp: 1 });
  assert.deepEqual(t.announced.map(([, text]) => text), [COPY.TXT_ROOM_01]);
  assert.deepEqual(t.handOffs, []);
  t.loop.advance(FULL_TIMES.words - FULL_TIMES.reveal);
  assert.equal(t.experience.state.name, 'WORDS_APPEARING');
  assert.deepEqual(t.handOffs.map(([, info]) => info), [{ skipped: false }]);
  assert.equal(t.announced.length, 1, 'announced once');
  const [doneAt, last] = t.log.at(-1);
  assert.ok(last === 'done' && doneAt > FULL_TIMES.words - 20, 'S01 ends with the hand-off');
});

test('reduced motion: no camera move, black for 600 ms, the room fades up by 1800 ms', () => {
  const t = setup({ reduced: true });
  enter(t);
  t.loop.advance(REDUCED_TIMES.words + 100);
  assert.equal(at(t, 'camera'), undefined, 'the camera never moves');
  const levelAt = (ms) => t.pictures.find(([time]) => time >= ms)[1];
  assert.equal(levelAt(300).dark, 1, 'black at 300 ms');
  const fading = levelAt(1200);
  assert.ok(fading.dark > 0 && fading.dark < 1, 'fading at 1200 ms');
  assert.equal(fading.lamp, fading.window, 'every light together, no filament dip');
  const [last, rest] = t.pictures.at(-1);
  assert.ok(last <= 1900 && rest.dark === 0 && rest.lamp === 1, 'at rest by 1900 ms');
  const [revealAt] = t.announced[0];
  assert.ok(revealAt >= REDUCED_TIMES.reveal && revealAt < REDUCED_TIMES.reveal + 20, 'room described at 1800 ms');
  assert.equal(t.handOffs[0][0] >= REDUCED_TIMES.words, true, 'S02 after the same 2 s rest');
  assert.ok(skipButton() === undefined);
});

test('Leave the Room comes back to the title card, and a new pass can start', () => {
  const t = setup();
  enter(t);
  t.loop.advance(800);
  skipButton().click();
  for (const type of ['NO', 'LEAVE']) t.experience.send({ type });
  assert.equal(t.experience.state.name, 'ENTRY');
  t.scene.showTitle();
  const cards = [...walk(doc.body)].filter((n) => n.className === 'en-title');
  assert.equal(cards.length, 1, 'one title card');
  button(doc.body, COPY.BTN_ENTRY_02).click();
  assert.equal(t.experience.state.name, 'ROOM_ENTERING');
});

test('all S01 strings match the spec character for character', () => {
  assert.equal(COPY.BTN_ENTRY_01, 'Enter the Room');
  assert.equal(COPY.BTN_ENTRY_02, 'Continue Muted');
  assert.equal(COPY.BTN_GLOBAL_04, 'Skip Intro');
  assert.equal(COPY.TXT_ROOM_01, "A bedroom at night. Rain on the window, a lamp over the desk, a cream rotary phone. On the corkboard, one note: DON'T DO IT.");
});

// The gift action on the room's title card.
const dialogs = () => [...walk(doc.body)].filter((n) => n.tagName === 'DIALOG');

test('gift: it opens one Gift_Flow, sends nothing to the experience, and close returns focus to the button', () => {
  globalThis.location = { href: 'https://dial.test/' };
  try {
    const t = setup();
    t.scene.showTitle();
    const gift = button(doc.body, COPY.BTN_ENTRY_03);
    gift.click();
    gift.click();
    assert.equal(dialogs().length, 1);
    assert.equal(t.experience.state.name, 'ENTRY');
    assert.equal(t.contexts.length, 0, 'no sound');
    button(doc.body, 'Close').click();
    assert.equal(dialogs().length, 0);
    assert.equal(doc.activeElement, gift);
    button(doc.body, COPY.BTN_ENTRY_01).click();
    assert.equal(t.experience.state.name, 'ROOM_ENTERING', 'Enter the Room still works');
  } finally {
    delete globalThis.location;
  }
});

test('gift: after a close, Continue Muted still works', () => {
  globalThis.location = { href: 'https://dial.test/' };
  try {
    const t = setup();
    t.scene.showTitle();
    button(doc.body, COPY.BTN_ENTRY_03).click();
    button(doc.body, 'Close').click();
    button(doc.body, COPY.BTN_ENTRY_02).click();
    assert.equal(t.experience.state.name, 'ROOM_ENTERING');
  } finally {
    delete globalThis.location;
  }
});

test('gift: a Gift_Flow that throws leaves the card usable and reports the error', () => {
  globalThis.location = { href: 'https://dial.test/' };
  try {
    const reported = [];
    const t = setup({ mountGift: () => { throw new Error('boom'); }, reportGift: (e) => reported.push(e.message) });
    t.scene.showTitle();
    button(doc.body, COPY.BTN_ENTRY_03).click();
    assert.deepEqual(reported, ['boom']);
    button(doc.body, COPY.BTN_ENTRY_03).click();
    assert.deepEqual(reported, ['boom', 'boom'], 'the flag was freed');
    button(doc.body, COPY.BTN_ENTRY_01).click();
    assert.equal(t.experience.state.name, 'ROOM_ENTERING');
  } finally {
    delete globalThis.location;
  }
});
