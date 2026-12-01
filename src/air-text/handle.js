// One line in the air: reveals its words on the plan's beats (or on a
// scene's own cues with `manual`), hangs in the air, and leaves by fading,
// by thinning into specks, or by regrouping into another line. Everything it
// starts (timers, animations, the node) goes when it is removed.
import { EASE, play, whenDone } from './anim.js';
import { formWord, linger, opacityOf, vanish } from './form.js';
import { buildLine } from './line.js';
import { revealPlan } from './plan.js';
import { regroup, REGROUP } from './regroup.js';

export function createLine(text, opts, env) {
  const reduced = opts.reduced ?? env.isReduced();
  const view = buildLine(text, { id: opts.id, className: opts.className ?? 'air-line--top' });
  const plan = revealPlan(text, { groups: opts.groups, gap: opts.gap, pause: opts.pause, reduced, instant: opts.instant });
  const bag = [];
  const timers = [];
  const fx = { reduced, field: env.field, rand: env.rand, now: env.now, palette: opts.palette, bag };
  let flights = [];
  let removed = false;
  let isSettled = false;
  let settle;
  let gone;
  const settled = new Promise((r) => (settle = r));
  const goneP = new Promise((r) => (gone = r));
  const later = (fn, ms) => (ms > 0 ? timers.push(env.schedule(fn, ms)) : fn());

  function settleNow() {
    if (isSettled || removed) return;
    isSettled = true;
    settle();
    if (!opts.manual && opts.hold !== undefined) later(() => line.vanish(opts.leave), opts.hold);
  }
  function leave(moves) {
    whenDone(moves, () => line.remove());
    return goneP;
  }

  const line = {
    node: view.node,
    text: view.text,
    plan,
    settled,
    gone: goneP,
    get words() {
      return view.words.map((w) => w.word);
    },
    get shown() {
      return view.words.filter((w) => w.shown).map((w) => w.word);
    },
    get mirrorText() {
      return view.mirrorText;
    },
    get glyphs() {
      return view.glyphs;
    },
    get removed() {
      return removed;
    },
    // Word i forms now (a Skip passes `instant`).
    reveal(i, { instant = false } = {}) {
      if (removed) return;
      const w = view.show(i);
      if (!w) return;
      const form = instant ? 0 : plan.steps[i].form;
      formWord(w, { ...fx, form });
      linger(w, i, fx);
      if (view.words.every((x) => x.shown)) later(settleNow, form);
    },
    revealAll() {
      view.words.forEach((_, i) => line.reveal(i, { instant: true }));
      settleNow();
    },
    // Fades the whole line to `to` (S02: the words hold at 90%).
    dim(to, duration) {
      play(view.node, [{ opacity: opacityOf(view.node) }, { opacity: to }], { duration, easing: EASE.inOut }, bag);
    },
    fadeOut(duration = 400) {
      return leave([play(view.node, [{ opacity: opacityOf(view.node) }, { opacity: 0 }], { duration, easing: EASE.inOut }, bag)]);
    },
    // Thins into rising specks, then is removed.
    vanish(duration = 900) {
      return leave(vanish(view, { ...fx, duration }));
    },
    // Builds `next` in the air and flies this line's glyphs into it.
    regroupInto(next, o = {}) {
      const target = createLine(next, { ...o, instant: true, manual: true, reduced }, env);
      target.revealAll();
      // Said once: from now on only the new line is read.
      view.node.setAttribute('aria-hidden', 'true');
      flights = regroup(view, { node: target.node, text: target.text, glyphs: target.glyphs }, {
        ...fx, motion: o.motion ?? REGROUP.full, palette: o.palette ?? fx.palette, done: o.done,
      });
      return target;
    },
    // Back after a regroup: the words return to their places.
    restore(duration = 300) {
      flights.forEach((a) => a?.cancel());
      flights = [];
      view.node.hidden = false;
      view.node.removeAttribute('aria-hidden');
      play(view.node, [{ opacity: 0 }, { opacity: opacityOf(view.node) }], { duration, easing: EASE.inOut, fill: 'none' }, bag);
    },
    remove() {
      if (removed) return;
      removed = true;
      timers.forEach((cancel) => cancel());
      bag.forEach((a) => a.cancel());
      flights.forEach((a) => a?.cancel());
      view.node.remove();
      env.lines.delete(line);
      gone();
    },
  };

  env.layer.append(view.node);
  env.lines.add(line);
  opts.announce?.(view.text);
  if (opts.instant) line.revealAll();
  else if (!opts.manual) plan.steps.forEach((s) => later(() => line.reveal(s.index), s.at));
  return line;
}
