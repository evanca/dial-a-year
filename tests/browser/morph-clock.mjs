// A stepped clock for the pin-to-panel morph, as page
// expressions. `start()` pauses every animation on the page and notes where
// each one is; `step(ms)` puts each at that spot plus ms × its own rate (a
// reversed close runs backwards), and finishes one that reaches its end so
// its end callback runs (after the step, as in a real frame); one first seen
// later (a hero drawn again mid-flight, an animation started by an end
// callback) joins at the step it was made on: while the clock runs a new
// animation is paused as it is made (script ones at once, CSS ones on the
// next frame), so it never runs on the real clock. `release()` finishes the
// finite ones and lets the endless ones (the lamp) play.
// Deterministic: no frame is left to timing. Also used for the slowed clips.
export const CLOCK = `window.__clock = (() => {
  const t0 = new Map();
  let at = 0;
  let running = false;
  const all = () => document.getAnimations();
  const animate = Element.prototype.animate;
  Element.prototype.animate = function (...args) {
    const a = animate.apply(this, args);
    if (running) a.pause();
    return a;
  };
  const hold = () => {
    if (!running) return;
    for (const a of all()) if (!t0.has(a) && a.playState === 'running') a.pause();
    requestAnimationFrame(hold);
  };
  return {
    start() {
      t0.clear();
      at = 0;
      for (const a of all()) { a.pause(); t0.set(a, a.currentTime ?? 0); }
      if (!running) { running = true; requestAnimationFrame(hold); }
      return true;
    },
    step(ms) {
      // A newcomer was made while the clock stood at the last step.
      for (const a of all()) {
        if (!t0.has(a)) { a.pause(); t0.set(a, (a.currentTime ?? 0) - at * a.playbackRate); }
      }
      at = ms;
      for (const a of all()) {
        if (a.playState === 'finished') continue;
        const time = t0.get(a) + at * a.playbackRate;
        const end = a.effect?.getComputedTiming().endTime;
        if (Number.isFinite(end) && (a.playbackRate > 0 ? time >= end : time <= 0)) a.finish();
        else a.currentTime = time;
      }
      return true;
    },
    release() {
      running = false;
      for (const a of all()) {
        if (Number.isFinite(a.effect?.getComputedTiming().endTime)) a.finish();
        else a.play();
      }
      return true;
    },
  };
})(), true`;

// Where each layer of the morph is drawn: its opacity with its ancestors',
// its centre, its drawn width and height (layout size × every scale on it)
// and the area of its box. null when it is not on the page.
export const MEASURE = `(() => {
  const pose = (el) => {
    if (!el?.isConnected) return null;
    let o = 1;
    for (let n = el; n instanceof Element; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
    const cs = getComputedStyle(el);
    const m = cs.transform === 'none' ? 1 : Math.hypot(new DOMMatrix(cs.transform).a, new DOMMatrix(cs.transform).b);
    const s = (cs.scale === 'none' ? 1 : parseFloat(cs.scale)) * m;
    const r = el.getBoundingClientRect();
    return { o: Math.round(o * 1000) / 1000, x: r.left + r.width / 2, y: r.top + r.height / 2,
      w: el.offsetWidth * s, h: el.offsetHeight * s, area: r.width * r.height };
  };
  return {
    copy: pose(document.querySelector('dialog .flight-copy')),
    hero: pose(document.querySelector('dialog[open] .stage-hero .obj-hero')),
    backCopy: pose(document.querySelector('.is-back .flight-copy')),
    ghost: pose(document.querySelector('.panel-flight .obj-hero')),
  };
})()`;
