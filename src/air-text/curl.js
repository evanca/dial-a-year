// Smoke filaments traced through a curl-noise flow. Pure. The flow is
// the curl of a smooth seeded stream function (a few sine waves at random
// angles and phases), so it swirls without sources or sinks, like air, and
// has no grid seams. A few filaments rise from a narrow foot; the higher
// they get, the stronger the swirl, so they leave the foot as one thin
// column, then curl, hook and fork apart, the way smoke turns from a calm
// thread to torn curls. They always keep rising, so none loops in place.
// `traceSmoke` deposits them into an alpha buffer; wisp.js tears it.

// A small seeded generator, so a seed always traces the same strand.
export function seededRand(seed) {
  let s = seed >>> 0;
  return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 4294967296;
}

// The stream function's waves for a seed: direction, wavenumber, phase.
export function flowFor(seed, waves = 5) {
  const rand = seededRand(seed * 2654435761);
  return Array.from({ length: waves }, (_, i) => {
    const a = rand() * Math.PI * 2;
    const k = (Math.PI * 2) / (0.28 + rand() * 0.5);
    return { kx: Math.cos(a) * k, ky: Math.sin(a) * k, phase: rand() * Math.PI * 2, amp: 1 / (1 + i * 0.5) / k };
  });
}

// The flow at (x, y), both 0…1 of the strand: the curl (∂ψ/∂y, −∂ψ/∂x).
export function curlAt(flow, x, y) {
  let vx = 0;
  let vy = 0;
  for (const w of flow) {
    const c = Math.cos(w.kx * x + w.ky * y + w.phase) * w.amp;
    vx += c * w.ky;
    vy -= c * w.kx;
  }
  return [vx, vy];
}

// Soft round dab of `weight` at (px, py), radius `r`, adding into `buf`.
function dab(buf, w, h, px, py, r, weight) {
  const x0 = Math.max(0, Math.floor(px - r));
  const x1 = Math.min(w - 1, Math.ceil(px + r));
  const y0 = Math.max(0, Math.floor(py - r));
  const y1 = Math.min(h - 1, Math.ceil(py + r));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = ((x + 0.5 - px) ** 2 + (y + 0.5 - py) ** 2) / (r * r);
      if (d < 1) buf[y * w + x] += weight * (1 - d) ** 2;
    }
  }
}

// Filaments from the foot (bottom centre) up through the flow, forking a few
// times. Each reads the flow at its own offset (`ox`), so neighbours and
// forks part ways instead of running in one groove.
export function traceSmoke(w, h, seed, { filaments = 4, forks = 5, swirl = 2.6 } = {}) {
  const buf = new Float32Array(w * h);
  const rand = seededRand(seed * 7919 + 1);
  const flow = flowFor(seed);
  const queue = Array.from({ length: filaments }, () => ({
    u: 0.5 + (rand() - 0.5) * 0.05, v: 0.97, ox: rand() * 0.5, kick: 0, weight: 0.7 + rand() * 0.3,
  }));
  let left = forks;
  const step = 0.5 / h;
  while (queue.length) {
    const f = queue.pop();
    let { u, v, kick } = f;
    while (v > 0.02 && u > 0.03 && u < 0.97) {
      const rise = 1 - v; // 0 at the foot, 1 at the top
      const [cx, cy] = curlAt(flow, u + f.ox, v);
      const amp = swirl * (0.1 + rise);
      u += (cx * amp + kick) * step;
      v += Math.min(-0.22, -0.8 + cy * amp) * step;
      kick *= 0.96;
      dab(buf, w, h, u * w, v * h, 0.7 + 5 * rise, f.weight * (1 - 0.7 * rise) * 0.2);
      if (left > 0 && rise > 0.2 && rand() < 0.012) {
        left--;
        queue.push({ u, v, ox: f.ox + 0.2 + rand() * 0.3, kick: (rand() < 0.5 ? -1 : 1) * (0.5 + rand() * 0.6), weight: f.weight * 0.7 });
      }
    }
  }
  return buf;
}
