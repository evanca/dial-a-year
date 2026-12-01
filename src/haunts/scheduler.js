import { RULES } from './rules.js';
import { hauntSettings } from './envelope.js';

// The one scheduler that owns every haunting detail. Pure: time comes
// from `clock`, chance from `random`, and the page describes the moment in a
// context passed to update() and signal():
//
//   { state, reading, intensity, reduced, tier, inView(id) }
//
//   state      the experience state name
//   reading    a dialog, caption, Operator line or held dial is up (or the
//              camera is moving): nothing starts, a running effect fades
//   intensity  'standard' | 'gentle' | 'muted';  reduced  motion reduced
//   tier       'high' | 'low';  inView(id)  the effect is inside the frame
//
// update(ctx) returns the running effect's frame, { id, t, plan, level,
// pose, done }, or null. One effect at a time; see rules.js for the numbers.
export function createHauntScheduler({ effects, clock, random = Math.random, rules = RULES, onCue = () => {} }) {
  let visitStart = null;
  let lastInput = -Infinity;
  let cooldownUntil = -Infinity;
  let used = new Set();
  let running = null; // { effect, plan, start, cue, fadeAt, fadeMs, frozenT, silent }

  const settingsOf = (ctx) => hauntSettings(ctx);
  const cap = (ctx) => (ctx.intensity === 'gentle' ? rules.perVisitGentle : rules.perVisit);

  // The plan an effect would run with now, or null when it may not start.
  // Only start() marks an effect used, so one skipped here or out of view
  // in pick() spends no turn of the visit cap and starts no cooldown.
  function eligible(effect, ctx) {
    if (used.has(effect.id) || !effect.tiers.includes(ctx.tier)) return null;
    const plan = effect.plan(settingsOf(ctx));
    if (!plan || !(plan.states ?? effect.states).includes(ctx.state)) return null;
    return plan;
  }

  // The rules every start obeys: a visit 20 s old, no cooldown, under the
  // cap, nothing to read, nothing running.
  function open(ctx, now) {
    return visitStart !== null && !running && !ctx.reading
      && now - visitStart >= rules.warmupMs && now >= cooldownUntil && used.size < cap(ctx);
  }

  function start(effect, plan, now, { silent = false } = {}) {
    used.add(effect.id);
    running = { effect, plan, start: now, cue: 0, fadeAt: null, fadeMs: 0, frozenT: null, silent };
  }

  function pick(trigger, ctx, now, { needsView, needsIdle }) {
    if (!open(ctx, now) || (needsIdle && now - lastInput < rules.idleMs)) return null;
    const choices = effects
      .filter((e) => e.trigger === trigger)
      .map((effect) => ({ effect, plan: eligible(effect, ctx) }))
      .filter(({ effect, plan }) => plan && (!needsView || ctx.inView(effect.id)));
    if (!choices.length) return null;
    const { effect, plan } = choices[Math.min(choices.length - 1, Math.floor(random() * choices.length))];
    start(effect, plan, now);
    return effect.id;
  }

  function fade(now, ctx) {
    if (!running || running.fadeAt !== null) return;
    running.fadeAt = now;
    running.fadeMs = ctx?.reduced ? rules.reducedFadeMs : rules.fadeMs;
    if (running.effect.lasting) running.frozenT = Math.min(now - running.start, running.plan.duration);
  }

  function frame(now) {
    const { effect, plan } = running;
    const t = running.frozenT ?? now - running.start;
    let level = 1;
    if (running.fadeAt !== null && !effect.lasting) {
      level = running.fadeMs > 0 ? Math.max(0, 1 - (now - running.fadeAt) / running.fadeMs) : 0;
    }
    // A sound plays only while the effect runs as planned, never in a fade.
    if (running.fadeAt === null && !running.silent) {
      while (running.cue < plan.cues.length && plan.cues[running.cue].at <= t) onCue(plan.cues[running.cue++].id);
    }
    const done = running.fadeAt !== null ? now >= running.fadeAt + running.fadeMs : t >= plan.duration;
    return { id: effect.id, t, plan, level, pose: effect.pose(Math.min(t, plan.duration), plan, level), done };
  }

  return {
    rules,
    get running() {
      return running?.effect.id ?? null;
    },
    get used() {
      return [...used];
    },
    get inVisit() {
      return visitStart !== null;
    },
    // A visit: PHONE_READY entered. Every effect is fresh again.
    beginVisit() {
      visitStart = clock();
      lastInput = visitStart;
      used = new Set();
      running = null;
      cooldownUntil = -Infinity;
    },
    endVisit() {
      visitStart = null;
      running = null;
    },
    // Any input, state change or caption: the running effect fades out and
    // counts as used; input also restarts the idle wait.
    input(ctx) {
      lastInput = clock();
      fade(lastInput, ctx);
    },
    interrupt(ctx) {
      fade(clock(), ctx);
    },
    update(ctx) {
      const now = clock();
      if (!running) pick('idle', ctx, now, { needsView: true, needsIdle: true });
      if (!running) return null;
      if (ctx.reading) fade(now, ctx);
      const current = frame(now);
      if (current.done) {
        running = null;
        cooldownUntil = now + rules.cooldownMs;
      }
      return current;
    },
    // A scene event ('dialog-close'): an effect waiting for it may start
    // now, under the same rules. A closing dialog is itself input, so the
    // shelf ghost skips the idle wait and the view check; any other event
    // needs both.
    signal(name, ctx) {
      const strict = name !== 'dialog-close';
      return pick(name, ctx, clock(), { needsView: strict, needsIdle: strict });
    },
    // The pointer is over this effect's area: it may start now under
    // the same rules as any start (warm-up, cooldown, cap, nothing running,
    // nothing to read) and only while it is in view, but not after idle time.
    hover(id, ctx) {
      const now = clock();
      const effect = effects.find((e) => e.id === id);
      if (!effect || !open(ctx, now) || !ctx.inView(id)) return null;
      const plan = eligible(effect, ctx);
      if (!plan) return null;
      start(effect, plan, now);
      return id;
    },
    // Review and tests only: start one named effect now, past every rule
    // except its own settings (null when they skip it). Silent if asked.
    force(id, ctx, { silent = false } = {}) {
      const effect = effects.find((e) => e.id === id);
      const plan = effect?.plan(settingsOf(ctx));
      if (!plan) return null;
      running = null;
      start(effect, plan, clock(), { silent });
      return id;
    },
  };
}
