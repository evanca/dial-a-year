// Dial Another Year: the papers crumble to dust.
// The papers go one after another, from the board's far corner toward the
// handset. Each one first ages for 150 ms (browner, flatter), then is eaten
// from its edges inward along a ragged noise front with a singed, burnt rim
// (dust-filter.js over an erosion map from erosion.js), while one canvas
// sheds fine grains from the moving front (particles.js). The room's things
// (tacks, thread, note, handset) never crumble. The board fades as the
// camera leaves and the promise resolves at 1400 ms, when the caller
// unmounts it; filters, canvas and maps go with it. Spotify cover art
// fades out whole first, so no filter ever touches it.
// Reduced motion: papers fade out in 400 ms. Low power: the ragged
// threshold alone, no ageing, rim or grains.
import { dustFilter, mapImage } from './dust-filter.js';
import { erosionMap, staggerFrom } from './erosion.js';
import { LIMIT, frontPixel, grainAt, grainsFor, paletteFor, spawn } from './particles.js';

export const PAPERS = '.paper, .tag, .stack__under, .year, .share, .horror-stamp';
export const TIMING = { spread: 380, age: 150, crumble: 650, fadeAt: 1000, fade: 400, done: 1400, reduced: 400 };
// The front starts outside the paper (the singe creeps in first) and ends past it.
export const FRONT = { from: -0.1, to: 1.05 };
const BUILDS_PER_FRAME = 3;

const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const frontAt = (local) => FRONT.from + (FRONT.to - FRONT.from) * clamp01((local - TIMING.age) / TIMING.crumble);
export const agingAt = (local) => clamp01(local / TIMING.age);

export function dissolve({
  root, reduced = false, low = false, limit = LIMIT.desktop, rand = Math.random,
  raf = globalThis.requestAnimationFrame?.bind(globalThis), now = () => globalThis.performance.now(),
  wait = (ms) => new Promise((resolve) => globalThis.setTimeout(resolve, ms)),
  toImage = mapImage,
}) {
  const papers = [...root.querySelectorAll(PAPERS)];
  // Spotify cover art is never filtered or eaten: it fades out
  // whole before the papers start to crumble (objects.css).
  root.querySelectorAll('.spotify-art').forEach((c) => c.classList.add('is-leaving'));
  if (reduced || !raf) {
    papers.forEach((p) => p.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: TIMING.reduced, easing: 'linear', fill: 'forwards' }));
    return wait(TIMING.reduced);
  }

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'dust-defs');
  svg.setAttribute('aria-hidden', 'true');
  root.append(svg);
  const board = (root.querySelector('.board') ?? root).getBoundingClientRect();
  const jobs = papers.map((el, i) => {
    const rect = el.getBoundingClientRect();
    return {
      el, rect, seed: 17 + i * 7919, palette: paletteFor(el.getAttribute('class')),
      w: el.offsetWidth || rect.width, h: el.offsetHeight || rect.height,
      cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2, map: null, fx: null, t: FRONT.from,
    };
  });
  const starts = staggerFrom(jobs.map((j) => ({ x: j.cx, y: j.cy })), { x: board.left, y: board.top }, TIMING.spread);
  jobs.forEach((j, i) => (j.start = starts[i]));

  const canvas = !low && limit > 0 ? grainCanvas(root) : null;
  const ctx = canvas?.getContext('2d');
  const ratio = canvas ? canvas.width / (globalThis.innerWidth || canvas.width) : 1;
  const grains = [];
  const begin = now();
  let running = true;

  function build(job, i) {
    job.map = erosionMap(job.w, job.h, { seed: job.seed });
    job.fx = dustFilter({ id: `dust-${i}-${job.seed}`, width: job.w, height: job.h, href: toImage(job.map), low });
    job.fx.set(FRONT.from, 0);
    svg.append(job.fx.filter);
    job.el.style.filter = `url(#${job.fx.filter.getAttribute('id')})`;
  }

  function frame() {
    if (!running) return;
    const t = now() - begin;
    let builds = 0;
    jobs.forEach((job, i) => {
      const local = t - job.start;
      if (!job.map) {
        if (local < -120 || builds >= BUILDS_PER_FRAME) return;
        builds++;
        build(job, i);
      }
      // Untouched before its turn; once gone, it drops its filter, so only
      // papers that are crumbling cost the compositor anything.
      if (job.gone || local < 0) return;
      const front = frontAt(local);
      job.fx.set(front, low ? 1 : agingAt(local));
      if (ctx) emit(job, job.t, front, t);
      job.t = front;
      if (front >= FRONT.to) {
        job.gone = true;
        job.el.style.opacity = '0';
        job.el.style.filter = '';
      }
    });
    if (ctx) draw(t);
    raf(frame);
  }

  function emit(job, t0, t1, t) {
    if (t1 <= Math.max(0, t0)) return;
    const n = Math.min(grainsFor(Math.max(0, t0), t1, job.w * job.h), limit - grains.length);
    for (let k = 0; k < n; k++) {
      const p = frontPixel(job.map, Math.max(0, t0), Math.min(1, t1), rand);
      if (p) grains.push(spawn({ x: job.cx - job.w / 2 + p.x, y: job.cy - job.h / 2 + p.y }, job.palette, t, rand));
    }
  }

  function draw(t) {
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = grains.length - 1; i >= 0; i--) {
      const g = grainAt(grains[i], t);
      if (!g) {
        grains.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = g.alpha;
      ctx.fillStyle = g.colour;
      ctx.fillRect(g.x, g.y, g.size, g.size);
    }
  }

  raf(frame);
  wait(TIMING.fadeAt).then(() => root.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: TIMING.fade, easing: 'linear', fill: 'forwards' }));
  return wait(TIMING.done).then(() => {
    running = false;
    canvas?.remove();
    svg.remove();
    jobs.forEach((j) => {
      j.el.style.filter = '';
      j.el.style.opacity = '';
    });
  });
}

function grainCanvas(root) {
  const canvas = document.createElement('canvas');
  canvas.className = 'dust-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const ratio = Math.min(globalThis.devicePixelRatio || 1, 2);
  canvas.width = Math.round((globalThis.innerWidth || 1) * ratio);
  canvas.height = Math.round((globalThis.innerHeight || 1) * ratio);
  root.append(canvas);
  return canvas;
}
