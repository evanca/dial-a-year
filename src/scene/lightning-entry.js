import { createCuePlayer } from '../audio/cue-player.js';
import { pickCues } from '../audio/cues.js';
import { flashPlan } from '../lightning/flash.js';
import { createLightning } from '../lightning/lightning.js';

// Binds the ambient lightning (src/lightning/) to the room: the flash channel
// lights the window and the room, the rumble plays on the ambience bus, and
// the quiet rules come from the page. The scheduler is polled on a timer
// that draws nothing; frames render only while a flash is lit.
//
// Review: window.__lightning is { trigger(double?), preview(ms, kind?),
// reset(), on(type, fn), sample(), nextAt }. preview freezes the room
// `ms` into a flash, silently, like __previewReaction.

export const LIGHTNING_CUES = pickCues(['amb/storm_distant_rumble']);
const POLL_MS = 200;
// A key or touch this recent means the player is busy (dialling, typing).
const INPUT_QUIET_MS = 6000;
// Anything on screen that the player must read, or a held dial.
const READING = 'dialog[open], .is-dragging, .whisper:not([hidden]):not(.is-faded), .ex-caption:not([hidden]), .cl-caption:not([hidden]), .tv-line:not([hidden]), body[data-tv-line]';

export function setupLightning({ settings, preference, loop, flashLight, reactions, director, root, roomIdle, timers = globalThis }) {
  let lastInput = -Infinity;
  for (const type of ['pointerdown', 'keydown', 'wheel']) {
    window.addEventListener(type, () => (lastInput = loop.now()), { capture: true, passive: true });
  }
  const quiet = () => document.hidden
    || !roomIdle()
    || reactions.busy
    || loop.now() - lastInput < INPUT_QUIET_MS
    || document.querySelector(READING) !== null;

  const lightning = createLightning({
    now: loop.now(),
    mode: () => (settings.values.intensity === 'gentle' ? 'off' : preference.reduced ? 'reduced' : 'standard'),
    quiet,
    sound: () => settings.soundOn,
  });

  const cues = createCuePlayer({ director, root, cues: LIGHTNING_CUES });
  cues.preload();
  lightning.on('thunder', () => cues.play('amb/storm_distant_rumble'));

  // While a flash is lit, every frame draws its level; then it rests at 0.
  let frozen = null;
  function animate(now) {
    if (frozen !== null) return false;
    const plan = lightning.current;
    const lit = plan !== null && now <= plan.end;
    flashLight.set('ambient', lit ? plan.sample(now) : 0);
    return lit;
  }
  lightning.on('flash', () => loop.add(animate));
  timers.setInterval(() => lightning.tick(loop.now()), POLL_MS);

  const review = {
    trigger(double = false) {
      frozen = null;
      return Boolean(lightning.trigger(loop.now(), { double }));
    },
    // The room held `ms` into a flash (`kind` as in flash.js), no thunder.
    preview(ms, kind) {
      const k = kind ?? (preference.reduced ? 'glow' : 'single');
      const plan = flashPlan(k, 0);
      frozen = plan.sample(ms);
      flashLight.set('ambient', frozen);
      loop.request();
      return { level: frozen, peak: plan.peak };
    },
    reset() {
      frozen = null;
      flashLight.set('ambient', 0);
      loop.request();
    },
    on: lightning.on,
    sample: () => lightning.sample(loop.now()),
    get nextAt() {
      return lightning.nextAt;
    },
  };
  window.__lightning = review;
  return lightning;
}
