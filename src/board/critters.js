// Spooky board effects: now and then a spider lowers on its thread
// from the top of the screen and climbs back up, or a moth circles the
// lamp. The moth is a drawn SVG. The spider is a small 3D Three.js spider
// (spider3d.js, loaded only when one may show) with the flat SVG below as
// its fallback on weak devices and where WebGL is missing. Both ride a
// Web Animation on transform and opacity. They never take a click or a
// focus stop, and sit in a screen-edge strip away from the pins. Rare on purpose: a random wait before each,
// one at a time, a cooldown after each, and a cap per board visit.
// Reduced motion, low power or a hidden tab: nothing moves, nothing shows.
import { mount } from '../artifacts/tree.js';

export const CRITTERS = {
  firstMs: [20000, 50000], // wait before the first one
  gapMs: [45000, 120000], // cooldown plus random wait between two
  maxVisible: 1,
  maxPerVisit: 4,
  threadPx: 320, // thread above the spider; reaches past the screen top
  bodyPx: 97, // the flat spider's own height under the thread (motion.css)
  bodyGlPx: 76, // the 3D spider's: its feet are 76 px under the thread's end
  curlMs: 700, // how long its legs take to draw in when it starts to climb
  // How low its feet hang (px from the top): over the wall and frame corner,
  // above the year card's pin (its head starts at about 105 px on a phone, 118 on a laptop).
  dropPx: [88, 96],
  dropMs: 5200,
  holdMs: [3000, 6000],
  // Slightly uneven: [share of the way, share of the time]; pauses between the steps.
  lower: [[0, 0], [0.4, 0.28], [0.4, 0.36], [0.8, 0.7], [0.8, 0.76], [1, 1]],
  climb: [[1, 0], [0.7, 0.2], [0.7, 0.28], [0.3, 0.6], [0.3, 0.66], [0, 1]],
  mothMs: 9000,
  mothLoops: [2, 3],
};

const span = ([a, b], rand) => a + (b - a) * rand();
// A hanging spider, abdomen up where the thread meets it, head down. Eight
// legs bent at the knee: a thick part to the knee and a thin part to the
// foot, so each leg tapers. Drawn on a 84-unit grid, shown 120 px wide.
const LEGS = [
  'M38 42 L23 25 L9 21', 'M37 44 L18 37 L4 47', 'M37 47 L18 53 L7 67', 'M39 49 L26 63 L19 81',
];
const leg = (d) => {
  const [from, knee, foot] = d.split(' L');
  return [
    ['svg:path', { className: 'critter__femur', d: `${from} L${knee}` }],
    ['svg:path', { className: 'critter__tibia', d: `M${knee} L${foot}` }],
  ];
};
const legs = (className, transform) => ['svg:g', { className: `critter__legs ${className}`, transform }, ...LEGS.flatMap(leg)];
const spiderArt = () => ['svg:svg', { className: 'critter__spider', viewBox: '0 0 84 84', 'aria-hidden': 'true' },
  ['svg:defs', {},
    ['svg:radialGradient', { id: 'critter-sheen', cx: '38%', cy: '30%', r: '70%' },
      ['svg:stop', { offset: '0', 'stop-color': '#5a4a72' }], ['svg:stop', { offset: '0.45', 'stop-color': '#1d1429' }],
      ['svg:stop', { offset: '1', 'stop-color': '#07040c' }]]],
  ['svg:ellipse', { className: 'critter__shadow', cx: '44', cy: '34', rx: '12', ry: '16' }],
  legs('critter__legs--l', null),
  legs('critter__legs--r', 'translate(84 0) scale(-1 1)'),
  ['svg:ellipse', { className: 'critter__abdomen', fill: 'url(#critter-sheen)', cx: '42', cy: '30', rx: '11', ry: '14' }],
  ['svg:path', { className: 'critter__mark', d: 'M42 20 L46 28 L42 38 L38 28Z M36 24 Q42 27 48 24 M35 31 Q42 34 49 31' }],
  ['svg:ellipse', { className: 'critter__abdomen-shine', cx: '37', cy: '23', rx: '3.2', ry: '5', transform: 'rotate(18 37 23)' }],
  ['svg:ellipse', { className: 'critter__head', cx: '42', cy: '46', rx: '6', ry: '5.5' }],
  ['svg:circle', { className: 'critter__eye', cx: '40', cy: '49', r: '0.9' }],
  ['svg:circle', { className: 'critter__eye', cx: '44', cy: '49', r: '0.9' }]];
const mothArt = () => ['svg:svg', { className: 'critter__moth', viewBox: '0 0 24 16', 'aria-hidden': 'true' },
  ['svg:path', { className: 'critter__wing', d: 'M12 8 C8 0 1 1 1 6 C1 11 7 13 12 9 C17 13 23 11 23 6 C23 1 16 0 12 8Z' }],
  ['svg:ellipse', { className: 'critter__body', cx: '12', cy: '9', rx: '1.4', ry: '4.5' }]];

// The spider's one animation: down in steps, hang, up in steps. Transform
// only. The thread is taller than the screen, so it always reaches the top.
export function spiderFrames({ drop, hold, body = CRITTERS.bodyPx }) {
  const length = CRITTERS.dropMs * 2 + hold;
  const at = (share) => `translateY(${Math.round(drop * share - CRITTERS.threadPx - body)}px)`;
  const step = ([share, time], from) => ({ transform: at(share), offset: (from + time * CRITTERS.dropMs) / length, easing: 'ease-in-out' });
  return [
    ...CRITTERS.lower.map((p) => step(p, 0)),
    ...CRITTERS.climb.map((p) => step(p, CRITTERS.dropMs + hold)),
  ];
}

export function createCritters({
  root, cork, win = globalThis, rand = Math.random, reduced = () => false, low = () => false,
  // The 3D spider: loadGl() resolves to createHost (spider3d-load.js); weak()
  // is the low quality tier. Without loadGl, or on a weak device, only the flat spider shows.
  loadGl = null, weak = () => false, lamp = () => null,
  later = (fn, ms) => win.setTimeout(fn, ms), clear = (id) => win.clearTimeout(id),
}) {
  const doc = win.document ?? globalThis.document;
  let timer = null;
  let shown = 0; // critters on screen now
  let total = 0; // shown this visit
  let live = null; // { node, anim }
  let alive = true;
  let host = null; // the 3D renderer host, once loaded
  let warmed = false;

  const quiet = () => reduced() || low() || doc?.visibilityState === 'hidden';
  const stopTimer = () => {
    if (timer !== null) clear(timer);
    timer = null;
  };

  // Loads Three.js once, ahead of the first spider, and only where a 3D one may show.
  function warm() {
    if (warmed || !loadGl || weak() || quiet()) return;
    warmed = true;
    loadGl().then((createHost) => {
      if (alive) host = createHost({ win });
    }, () => {}); // no library: the flat spider stays
  }

  function finish() {
    live?.stop?.();
    live?.extra?.forEach((a) => a.cancel?.());
    live?.anim?.cancel?.();
    live?.node.remove();
    live = null;
    shown = 0;
  }

  function end() {
    finish();
    plan(CRITTERS.gapMs);
  }

  function spider() {
    const drop = Math.round(span(CRITTERS.dropPx, rand));
    const hold = span(CRITTERS.holdMs, rand);
    const length = CRITTERS.dropMs * 2 + hold;
    const node = mount(['div', { className: 'critter critter--spider', 'aria-hidden': 'true', vars: { '--at': `${span([0, 1], rand).toFixed(1)}%`, '--thread': `${CRITTERS.threadPx}px`, '--body': `${CRITTERS.bodyPx}px` } },
      ['div', { className: 'critter__thread' }], spiderArt()]);
    root.append(node);
    let anim = null;
    const climbAt = CRITTERS.dropMs + hold;
    // Legs draw in as the climb starts (0 hanging .. 1 climbing).
    const curl = () => Math.min(1, Math.max(0, (Number(anim?.currentTime ?? 0) - climbAt) / CRITTERS.curlMs));
    const gl = weak() ? null : host?.show({ parent: node, lamp, curl });
    let body = CRITTERS.bodyPx;
    let extra = [];
    if (gl) {
      node.querySelector('.critter__spider').remove();
      body = CRITTERS.bodyGlPx;
      node.style.setProperty('--body', `${body}px`);
    } else {
      // The flat spider: its legs wiggle, and it sways a little.
      const wiggle = (sel, deg, ms) => node.querySelector?.(sel)?.animate?.(
        [{ transform: `rotate(${-deg}deg)` }, { transform: `rotate(${deg}deg)` }],
        { duration: ms, direction: 'alternate', iterations: Infinity, easing: 'ease-in-out' });
      extra = [
        wiggle('.critter__legs--l', 3.5, 1300), wiggle('.critter__legs--r', -3.5, 1100),
        wiggle('.critter__spider', 2.5, 2900),
      ].filter(Boolean);
    }
    anim = node.animate?.(spiderFrames({ drop, hold, body }), { duration: length, fill: 'both' });
    return { node, anim, extra, stop: gl ? () => gl.stop() : null };
  }

  function moth() {
    const loops = Math.round(span(CRITTERS.mothLoops, rand));
    const length = CRITTERS.mothMs * loops;
    const node = mount(['div', { className: 'critter critter--moth', 'aria-hidden': 'true' },
      ['div', { className: 'critter__orbit' }, mothArt()]]);
    cork.append(node);
    const orbit = node.querySelector?.('.critter__orbit');
    const spin = orbit?.animate?.([{ transform: 'rotate(0turn)' }, { transform: 'rotate(1turn)' }],
      { duration: CRITTERS.mothMs, iterations: loops, easing: 'linear' });
    const anim = node.animate?.([{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.92 }, { opacity: 0 }],
      { duration: length, fill: 'both' });
    return { node, anim: anim ?? spin, length };
  }

  function show() {
    timer = null;
    if (!alive || quiet() || shown >= CRITTERS.maxVisible || total >= CRITTERS.maxPerVisit) return;
    const useMoth = rand() < 0.4;
    live = useMoth ? moth() : spider();
    shown += 1;
    total += 1;
    const ms = useMoth ? live.length : CRITTERS.dropMs * 2 + CRITTERS.holdMs[1] + 500;
    const done = live.anim;
    if (done && 'onfinish' in done) done.onfinish = end;
    else timer = later(end, ms);
  }

  function plan(range) {
    stopTimer();
    if (!alive || quiet() || total >= CRITTERS.maxPerVisit) return;
    timer = later(show, Math.round(span(range, rand)));
  }

  // Motion preference or tab visibility changed: stop at once, or start waiting again.
  function sync() {
    if (quiet()) {
      stopTimer();
      finish();
    } else if (alive && timer === null && !live) {
      warm();
      plan(total ? CRITTERS.gapMs : CRITTERS.firstMs);
    }
  }

  doc?.addEventListener?.('visibilitychange', sync);
  plan(CRITTERS.firstMs);
  warm();
  return {
    sync,
    get visible() {
      return shown;
    },
    destroy() {
      alive = false;
      stopTimer();
      finish();
      host?.dispose();
      host = null;
      doc?.removeEventListener?.('visibilitychange', sync);
    },
  };
}
