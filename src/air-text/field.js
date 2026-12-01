// One canvas of particles over the viewport for every air line, on the
// board dust's pattern (src/board/dust.js): a fixed, aria-hidden canvas at
// most 2× device pixels, drawn on animation frames only while particles
// live, then cleared and idle. `limit` caps live particles; extra spawns are
// dropped, never queued. Without a 2D context (tests, low power) nothing is
// kept or drawn.
import { particleAt } from './particles.js';
import { wispSprite } from './wisp.js';

export function createField({
  parent, limit, raf = globalThis.requestAnimationFrame?.bind(globalThis),
  now = () => globalThis.performance.now(),
}) {
  const live = [];
  const sprites = new Map();
  let canvas = null;
  let ctx = null;
  let ratio = 1;
  let running = false;
  let spawned = 0;

  function resize() {
    ratio = Math.min(globalThis.devicePixelRatio || 1, 2);
    canvas.width = Math.round((globalThis.innerWidth || 1) * ratio);
    canvas.height = Math.round((globalThis.innerHeight || 1) * ratio);
  }
  function ensure() {
    if (canvas || !raf) return ctx;
    canvas = document.createElement('canvas');
    canvas.className = 'air-field';
    canvas.setAttribute('aria-hidden', 'true');
    ctx = canvas.getContext?.('2d') ?? null;
    parent.append(canvas);
    resize();
    globalThis.addEventListener?.('resize', resize);
    return ctx;
  }

  // A torn strand of smoke (wisp.js) in one smoke colour, drawn once, stamped many times.
  function sprite(colour, variant) {
    const key = `${colour}|${variant}`;
    if (!sprites.has(key)) sprites.set(key, wispSprite(colour, variant));
    return sprites.get(key);
  }
  // Stamps a strand at its place, turned to its angle, stretched to its size,
  // and mirrored for half of them so the few shapes look like many.
  function drawWisp(p) {
    const c = Math.cos(p.angle) * ratio;
    const s = Math.sin(p.angle) * ratio;
    const f = p.flip ? -1 : 1;
    ctx.setTransform(c * f, s * f, -s, c, p.x * ratio, p.y * ratio);
    ctx.drawImage(sprite(p.colour, p.variant), -p.width / 2, -p.height / 2, p.width, p.height);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  function frame() {
    if (!running || !ctx) return;
    const t = now();
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, canvas.width / ratio, canvas.height / ratio);
    for (let i = live.length - 1; i >= 0; i--) {
      const p = particleAt(live[i], t);
      if (!p) {
        if (t >= live[i].born) live.splice(i, 1); // faded; not yet born stays
        continue;
      }
      ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
      if (p.soft) {
        // Smoke veils what is behind it; specks add a little light.
        ctx.globalCompositeOperation = 'source-over';
        drawWisp(p);
      } else {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = p.colour;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        if (p.tx !== undefined) {
          ctx.globalAlpha *= 0.4;
          ctx.strokeStyle = p.colour;
          ctx.lineWidth = p.size * 0.7;
          ctx.beginPath();
          ctx.moveTo(p.tx, p.ty);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    if (live.length) raf(frame);
    else running = false;
  }

  return {
    // Live particles now, and all ever accepted (for tests and profiling).
    get count() {
      return live.length;
    },
    get spawned() {
      return spawned;
    },
    get limit() {
      return limit;
    },
    get running() {
      return running;
    },
    // Accepts as many as fit under the cap; returns how many it took.
    add(list) {
      if (!ensure()) return 0;
      const taken = list.slice(0, Math.max(0, limit - live.length));
      live.push(...taken);
      spawned += taken.length;
      if (taken.length && !running) {
        running = true;
        raf(frame);
      }
      return taken.length;
    },
    // Smoke strand sprites made so far (for tests and profiling).
    get sprites() {
      return sprites.size;
    },
    clear() {
      live.length = 0;
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    },
    dispose() {
      running = false;
      live.length = 0;
      sprites.clear();
      globalThis.removeEventListener?.('resize', resize);
      canvas?.remove();
      canvas = ctx = null;
    },
  };
}
