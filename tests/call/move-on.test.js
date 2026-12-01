// The chosen branch moves on by itself: the stretch
// starts the moment the chuckle ends (sound on), once the last caption has
// had its hold (sound off, or captions on), the later of the two, with no
// pause added. Skip goes to the tunnel at any point, and focus never lands
// on a button that is not there.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { COPY } from '../../src/call/copy.js';
import { CHOSEN_LINES, chosenCues, MOVE_ON_MAX_MS } from '../../src/call/timing.js';
import { CHOSEN_TAKES, VOICE_TEXT, WHISPER_TAKES } from '../../src/audio/voice-cues.js';
import { button } from '../share/fake-dom.js';
import { toQuestion } from './harness.js';

afterEach(() => delete globalThis.document);

// A first call's chosen run: the first three chosen takes, the first whisper.
const take = (id) => ({ id, text: VOICE_TEXT[id] });
const CHOSEN_CUES = chosenCues({
  lines: CHOSEN_LINES.map((id, i) => ({ id, take: take(CHOSEN_TAKES[i]) })),
  whisper: { take: take(WHISPER_TAKES[0]) },
});
const cue = (id) => CHOSEN_CUES.find((c) => c.id === id);
const CHUCKLE = cue('SFX_CHUCKLE_01');
const WHISPER = cue('WHISPER_01');
const STRETCH = 2200;
const FRAME = 16;

// Frames step by hand, with the promise queue drained after each, so a
// wait that settles mid-frame acts before the next one. A beat lands up to
// three frames late: its cue's frame, the wait's frame, the stretch cue's.
async function play(t, ms) {
  const end = t.loop.now() + ms;
  while (t.loop.now() < end) {
    t.loop.advance(Math.min(FRAME, end - t.loop.now()));
    await new Promise((resolve) => setImmediate(resolve));
  }
}

// Into the chosen lines; `at` is when CHOSEN_CONFIRMED began.
async function chosen(options) {
  const t = toQuestion(options);
  if (options?.soundOn) {
    t.sound.end('OP_CALL_01');
    await Promise.resolve();
  }
  t.press(COPY.BTN_CALL_01);
  assert.equal(t.state, 'CHOSEN_CONFIRMED');
  return { t, at: t.loop.now() };
}

const stretchAt = (t) => t.stage.log.find(([, k, a]) => k === 'react' && a === 'stretch')?.[0];
const near = (actual, expected, label) => assert.ok(actual >= expected && actual - expected <= 3 * FRAME, `${label}: ${actual} vs ${expected}`);

test('the TV line holds while the chuckle plays: a chuckle that ends first waits for it', async () => {
  const { t, at } = await chosen({ soundOn: true, captions: false });
  await play(t, CHUCKLE.at + 200);
  t.sound.end('SFX_CHUCKLE_01');
  await play(t, WHISPER.at + WHISPER.data.duration - CHUCKLE.at);
  near(stretchAt(t), at + WHISPER.at + WHISPER.data.duration, 'stretch');
});

test('sound on, captions off: the stretch starts as the chuckle ends, then the tunnel', async () => {
  const { t, at } = await chosen({ soundOn: true, captions: false });
  // The chuckle ends after the TV's whisper line has had its hold.
  const ends = Math.max(CHUCKLE.at + 700, WHISPER.at + WHISPER.data.duration + 100);
  await play(t, ends);
  assert.equal(stretchAt(t), undefined, 'the chuckle is still playing');
  t.sound.end('SFX_CHUCKLE_01');
  await play(t, 2 * FRAME);
  near(stretchAt(t), at + ends, 'stretch');
  await play(t, STRETCH - 4 * FRAME);
  assert.equal(t.state, 'CHOSEN_CONFIRMED', 'the stretch runs its 2200 ms');
  await play(t, 4 * FRAME);
  assert.equal(t.state, 'TIME_TUNNEL');
  assert.deepEqual(t.calls('handOff'), [1985]);
});

test('sound off, captions off: on once the whisper\'s TV line has had its hold', async () => {
  const { t, at } = await chosen({ soundOn: false, captions: false });
  await play(t, CHUCKLE.at + MOVE_ON_MAX_MS);
  near(stretchAt(t), at + WHISPER.at + WHISPER.data.duration, 'stretch');
});

test('sound off, captions on: on once the chuckle caption has had its hold', async () => {
  const { t, at } = await chosen({ soundOn: false, captions: true });
  await play(t, CHUCKLE.at + MOVE_ON_MAX_MS);
  near(stretchAt(t), at + CHUCKLE.at + CHUCKLE.data.duration, 'stretch');
});

test('sound and captions on: the later of the chuckle ending and the caption hold', async () => {
  // A short chuckle: the caption decides.
  const quick = await chosen({ soundOn: true, captions: true });
  await play(quick.t, CHUCKLE.at + 300);
  quick.t.sound.end('SFX_CHUCKLE_01');
  await play(quick.t, MOVE_ON_MAX_MS);
  near(stretchAt(quick.t), quick.at + CHUCKLE.at + CHUCKLE.data.duration, 'caption hold');

  // A long chuckle: its end decides.
  const slow = await chosen({ soundOn: true, captions: true });
  const ends = CHUCKLE.data.duration + 1000;
  await play(slow.t, CHUCKLE.at + ends);
  assert.equal(stretchAt(slow.t), undefined, 'waits for the chuckle');
  slow.t.sound.end('SFX_CHUCKLE_01');
  await play(slow.t, 2 * FRAME);
  near(stretchAt(slow.t), slow.at + CHUCKLE.at + ends, 'chuckle end');
});

test('a chuckle that never reports its end still moves on, at the cap', async () => {
  const { t, at } = await chosen({ soundOn: true, captions: false });
  await play(t, CHUCKLE.at + MOVE_ON_MAX_MS + 100);
  near(stretchAt(t), at + CHUCKLE.at + MOVE_ON_MAX_MS, 'stretch');
  t.sound.end('SFX_CHUCKLE_01');
  await play(t, STRETCH + 200);
  assert.equal(t.calls('react').filter((r) => r === 'stretch').length, 1, 'one stretch');
  assert.deepEqual(t.calls('handOff'), [1985]);
});

test('reduced motion: the same timing, then a short beat to the tunnel', async () => {
  const { t, at } = await chosen({ soundOn: false, captions: true, reduced: true });
  await play(t, CHUCKLE.at + CHUCKLE.data.duration + 2 * FRAME);
  near(stretchAt(t), at + CHUCKLE.at + CHUCKLE.data.duration, 'stretch');
  await play(t, 300);
  assert.equal(t.state, 'TIME_TUNNEL');
  assert.deepEqual(t.calls('handOff'), [1985]);
});

test('Skip at every beat of the chosen branch goes to the tunnel once; nothing moves on after', async () => {
  const end = CHUCKLE.at + CHUCKLE.data.duration;
  const beats = [0, cue('OP_CHOSEN_02').at, WHISPER.at, CHUCKLE.at, CHUCKLE.at + 500, end + 100, end + STRETCH - 200];
  for (const beat of beats) {
    for (const how of ['skip', 'escape']) {
      const { t } = await chosen({ soundOn: false, captions: true });
      await play(t, beat);
      const skip = button(t.doc.body, COPY.BTN_SKIP_01);
      assert.equal(skip.hidden, false, `Skip shows at ${beat}`);
      assert.equal(t.doc.activeElement, skip, `focus on Skip at ${beat}`);
      if (how === 'skip') skip.click();
      else t.escape();
      assert.equal(t.state, 'TIME_TUNNEL', `${how} at ${beat}`);
      assert.equal(skip.hidden, true, 'the call\'s Skip goes with the call');
      const stretches = t.calls('react').filter((r) => r === 'stretch').length;
      await play(t, end + MOVE_ON_MAX_MS + STRETCH);
      assert.deepEqual(t.calls('handOff'), [1985], `one hand-off after ${how} at ${beat}`);
      assert.equal(t.calls('react').filter((r) => r === 'stretch').length, stretches, 'no stretch after Skip');
    }
  }
});

test('the wrong-number branch still waits on Try calling again', async () => {
  const t = toQuestion();
  t.press(COPY.BTN_CALL_02);
  await play(t, 20000);
  assert.equal(t.state, 'WRONG_NUMBER');
  assert.equal(t.doc.activeElement, button(t.doc.body, COPY.BTN_WRONG_01));
  assert.equal(stretchAt(t), undefined);
});
