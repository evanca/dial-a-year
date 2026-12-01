// Where each fragment flies, with no Three.js: a seeded
// placement on the tunnel wall and a pose that is a pure function of the
// frame, so ?t= frames match the live run and the clear zone is testable.
import { clearAlpha } from './clear-zone.js';

export const SPAN = 34;

export function placement(i, n, rand) {
  // Two thirds on the left and right walls, the rest high or low.
  const lane = i % 3;
  const base = lane === 0 ? Math.PI : lane === 1 ? 0 : (i % 2 ? 0.5 : -0.5) * Math.PI;
  const theta = base + (rand() - 0.5) * (lane === 2 ? 0.9 : 1.3);
  return {
    theta,
    rho: 1.05 + rand() * 0.8,
    z0: -((i + rand() * 0.8) / n) * SPAN,
    size: 0.34 + rand() * 0.26,
    phase: rand() * 6.283,
    wx: 0.6 + rand() * 0.8,
    wy: 0.5 + rand() * 0.8,
    roll: (rand() - 0.5) * 1.4,
    dir: rand() < 0.5 ? -1 : 1,
  };
}

// The plane's size for a painting of `aspect` (width / height).
export function planeSize(place, aspect) {
  const a = Math.min(aspect, 3.2);
  return { width: place.size * Math.sqrt(a), height: place.size / Math.sqrt(a) };
}

// Position, tumble and crumble at frame `f` (sequence.frameAt). Fragments
// recycle to the far end when they pass the camera.
export function fragmentPose(p, f) {
  const s = f.t / 1000;
  const z = ((p.z0 + f.travel) % SPAN + SPAN) % SPAN - SPAN;
  const pull = 1 - 0.55 * f.collapse;
  const theta = p.theta + f.collapse * 1.1 * p.dir + 0.05 * s * p.dir;
  return {
    x: Math.cos(theta) * p.rho * pull,
    y: Math.sin(theta) * p.rho * pull,
    z,
    rx: 0.5 * Math.sin(s * p.wx + p.phase),
    ry: 0.6 * Math.sin(s * p.wy + p.phase * 1.7),
    rz: p.roll + 0.22 * s * p.dir,
    crumble: Math.max(0, Math.min(1, (z + 2.6) / 2.2)),
  };
}

// The opacity a fragment may have: its own fade-in
// times the clear zone's, so it is never drawn over the year.
export function fragmentAlpha(pose, size, base, box, tanHalf) {
  const radius = 0.5 * Math.hypot(size.width, size.height);
  return base * clearAlpha({ x: pose.x, y: pose.y, z: pose.z, radius }, box, tanHalf);
}
