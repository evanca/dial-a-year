// The review overlay for ?areas=1: draws every haunt's area, its
// anchor and its name, and marks the ones out of view. Never drawn in
// normal play; it takes no pointer events.
import { areaAt } from '../../haunts/areas.js';

const STEP = 6;

export function setupAreasOverlay({ areas, canvas, bindings }) {
  const layer = document.createElement('canvas');
  layer.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:5';
  document.body.append(layer);
  const hue = (id, ids) => (ids.indexOf(id) * 360) / ids.length;

  function draw() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    layer.width = w;
    layer.height = h;
    const g = layer.getContext('2d');
    const sites = areas.sites();
    const ids = sites.map((s) => s.id);
    for (let y = 0; y < h; y += STEP) {
      for (let x = 0; x < w; x += STEP) {
        const id = areaAt(sites, x + STEP / 2, y + STEP / 2);
        const out = !bindings.inView(id);
        g.fillStyle = `hsla(${hue(id, ids)} 90% 55% / ${out ? 0.1 : 0.32})`;
        g.fillRect(x, y, STEP, STEP);
      }
    }
    g.font = '12px sans-serif';
    for (const { id, x, y } of sites) {
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(x, y, 4, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#000';
      g.lineWidth = 3;
      const text = bindings.inView(id) ? id : `${id} (out of view)`;
      g.strokeText(text, x + 7, y + 4);
      g.fillText(text, x + 7, y + 4);
    }
  }
  draw();
  addEventListener('resize', draw);
  setInterval(draw, 500);
}
