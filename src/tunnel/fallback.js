// The still tunnel in plain DOM: what reduced
// motion always shows, and what full motion falls back to without WebGL or
// when the watchdog gives up. The year in the dates face, six painted
// fragments pinned still at the sides, clear of the year and the controls
// (fallback-layout.js). It fades in over the room plate and then changes by
// opacity only: no vortex, no spin, no zoom, nothing in flight. Same clock,
// cues, captions, click and black beat.
import { seeded } from './art-kit.js';
import { paint as paintArt } from './painters.js';
import { reducedFrameAt, stillPaperAlpha } from './sequence.js';
import { fallbackLayout, yearFont } from './fallback-layout.js';
import { measuredZone } from './fallback-zones.js';

// The real bounds of the top controls as laid out now (the cluster wraps
// on narrow landscape screens), on top of the layout's own safe margins.
function measureControls() {
  const els = globalThis.document?.querySelectorAll?.('.utility-cluster, .tn-skip') ?? [];
  return [...els].map((el) => el.getBoundingClientRect?.()).filter((r) => r && r.width > 0 && r.height > 0);
}

export function createFallback({
  host, year, specs, images, size = () => ({ width: innerWidth, height: innerHeight }), paint = paintArt,
  controls = measureControls,
}) {
  const root = document.createElement('div');
  root.className = 'tn-fallback';
  const label = document.createElement('p');
  label.className = 'tn-fallback__year';
  label.textContent = String(year);
  root.append(label);
  const arts = specs.slice(0, 6).map((spec, i) => {
    const art = paint(spec, { year, rand: seeded(1009 * (i + 1) + year), img: images.get(spec.src) ?? null });
    art.canvas.className = 'tn-fallback__paper';
    root.append(art.canvas);
    return art;
  });
  const papers = arts.map((a) => a.canvas);

  function layout() {
    const { width, height } = size();
    label.style.fontSize = `${yearFont(width)}px`;
    const avoid = controls().map(measuredZone);
    fallbackLayout({ width, height, aspects: arts.map((a) => a.aspect), avoid }).forEach((slot, i) => {
      const s = papers[i].style;
      papers[i].hidden = !slot;
      if (!slot) return;
      s.left = `${slot.left}px`;
      s.top = `${slot.top}px`;
      s.width = `${slot.width}px`;
      s.rotate = `${slot.rot}deg`;
    });
  }
  layout();
  host.append(root);
  let black = false;
  return {
    root,
    resize: layout,
    black: () => (black = true),
    draw(t) {
      const r = reducedFrameAt(t);
      root.style.opacity = black || r.black ? '0' : String(r.dissolve);
      papers.forEach((p, i) => (p.style.opacity = String(stillPaperAlpha(r, i))));
    },
    dispose: () => root.remove(),
  };
}
