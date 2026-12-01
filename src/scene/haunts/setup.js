import { createCuePlayer } from '../../audio/cue-player.js';
import { EFFECTS, effectById } from '../../haunts/effects/index.js';
import { createHauntScheduler } from '../../haunts/scheduler.js';
import { DIALOG_STATES, ROOM_STATES } from '../../haunts/rules.js';
import { HAUNT_CUES } from '../../haunts/sound-cues.js';
import { parseHauntParam } from '../../haunts/preview.js';
import { createHauntBindings } from './bindings.js';
import { setupReview } from './review.js';
import { createAreas } from './areas.js';
import { setupAreasOverlay } from './areas-overlay.js';

// Binds the haunting details (src/haunts/) to the room. The scheduler
// is polled on a timer that draws nothing; frames render only while an
// effect runs. Time is the frame loop's, so a hidden tab pauses it.
//
// Hover and tap: the pointer over a haunt's area (src/haunts/areas.js)
// plays that haunt through scheduler.hover(), under the same rules. A mouse
// hovers; a touch tap that hit neither the phone nor an item taps. ?areas=1
// draws the areas for review.
//
// Returns { signal(name), tap(event), scheduler, bindings }; the room item reactions
// reuse the TV's and the handprint's bindings. A scene event an
// effect may ride goes through signal().
//
// Review: ?haunt=<id> keeps the scheduler off and opens the hooks in
// review.js instead.

const AUDIO_ROOT = '../../public/assets/audio/';
const POLL_MS = 500;
// After a dialog closes, the shelf ghost waits for the dialog to leave.
const CLOSE_DELAY_MS = 350;
const INPUTS = ['pointerdown', 'keydown', 'wheel'];
// Anything on screen the player must read, or a held dial.
const READING = 'dialog[open], .is-dragging, .whisper:not([hidden]):not(.is-faded), .ex-caption:not([hidden]), .cl-caption:not([hidden]), .tv-line:not([hidden]), body[data-tv-line]';

export function setupHaunts({
  room, phone, lights, camera, canvas, loop, experience, settings, preference, tier, director, rig, params, restLevels, onShadow = () => {},
  timers = globalThis,
}) {
  const bindings = createHauntBindings({ room, phone, lights, camera, canvas, onShadow, restLevels, tier });
  const cues = createCuePlayer({ director, root: AUDIO_ROOT, cues: HAUNT_CUES });
  const scheduler = createHauntScheduler({ effects: EFFECTS, clock: loop.now, onCue: (id) => cues.play(id) });

  const reading = () => rig.moving || document.querySelector(READING) !== null;
  const context = () => ({
    state: experience.state.name,
    reading: reading(),
    intensity: settings.values.intensity,
    reduced: preference.reduced,
    tier: tier.hauntTier,
    inView: bindings.inView,
  });

  // The pose shown now; a finished effect goes back to rest unless it lasts.
  let shown = null;
  function show(frame) {
    if (shown && shown !== frame.id) bindings.get(shown).rest();
    shown = frame.id;
    bindings.get(frame.id).apply(frame.pose);
    if (frame.done && !effectById(frame.id).lasting) {
      bindings.get(frame.id).rest();
      shown = null;
    }
  }
  function animate() {
    const frame = scheduler.update(context());
    if (!frame) return false;
    show(frame);
    return !frame.done;
  }
  const run = () => loop.add(animate);

  // Build the crawling-hand mesh once at setup time (visible = false) so
  // the following warmUp() / renderer.compileAsync() call can compile its
  // custom skin shader before the hand ever needs to appear. The mesh stays
  // invisible until apply() is called; it adds no draw call at rest.
  function warmHand() {
    bindings.get('crawling-hand')?.warmup?.();
  }

  function restAll() {
    bindings.restAll();
    shown = null;
    loop.request();
  }

  const areas = createAreas({ camera, canvas, phone, bindings, ids: EFFECTS.map((e) => e.id) });
  if (params?.get?.('areas') === '1') {
    setupAreasOverlay({ areas, canvas, bindings });
    window.__hauntAreas = () => areas.sites().map((s) => ({ ...s, inView: bindings.inView(s.id) }));
  }
  // The haunt under the pointer starts now, or nothing happens.
  const playAt = (event) => {
    const id = rig.view === 'room' ? areas.at(event) : null;
    if (!id || !scheduler.hover(id, context())) return false;
    show(scheduler.update(context()));
    run();
    return true;
  };

  const review = parseHauntParam(location.search);
  if (review) {
    return { ...setupReview({ review, scheduler, bindings, settings, preference, context, run, restAll, show, loop }), bindings, tap: () => false };
  }

  // Mouse only, at most one lookup per frame, like the pointer cue in input.js.
  let hoverEvent = null;
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (!hoverEvent) requestAnimationFrame(() => {
      const event = hoverEvent;
      hoverEvent = null;
      playAt(event);
    });
    hoverEvent = e;
  });

  for (const type of INPUTS) {
    window.addEventListener(type, () => scheduler.input({ reduced: preference.reduced }), { capture: true, passive: true });
  }

  experience.subscribe((next, previous) => {
    scheduler.interrupt({ reduced: preference.reduced });
    const inRoom = ROOM_STATES.includes(next.name);
    if (!inRoom && scheduler.inVisit) {
      scheduler.endVisit();
      restAll();
    } else if (inRoom && !scheduler.inVisit && next.name === 'PHONE_READY') {
      scheduler.beginVisit();
    }
    if (next.name === 'PHONE_READY' && DIALOG_STATES.includes(previous.name)) {
      timers.setTimeout(() => experience.state.name === 'PHONE_READY' && scheduler.signal('dialog-close', context()) && run(), CLOSE_DELAY_MS);
    }
  });
  if (experience.state.name === 'PHONE_READY') scheduler.beginVisit();
  warmHand();

  timers.setInterval(() => {
    if (scheduler.running || document.hidden) return;
    const frame = scheduler.update(context());
    if (frame) {
      show(frame);
      run();
    }
  }, POLL_MS);

  const signal = (name) => Boolean(scheduler.signal(name, context()) && run());
  // Test hooks for the lamp-dark browser regression, only with ?test:
  // __playHaunt(id) starts a haunt now, as review.js does on the ?haunt=
  // path; __hauntRunning() names the one playing, or null once it has ended.
  if (params?.has?.('test')) {
    window.__hauntRunning = () => scheduler.running;
    window.__playHaunt = (id) => {
      if (!scheduler.force(id, context())) return false;
      const frame = scheduler.update(context());
      if (frame) show(frame);
      run();
      return true;
    };
  }
  return { signal, tap: playAt, scheduler, bindings };
}
