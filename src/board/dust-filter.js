// One paper's crumble as an SVG filter. The erosion map
// (erosion.js) goes in as an image, alpha = when each pixel goes. A steep
// alpha ramp moving with `t` keeps what is left; two thin bands just ahead
// of the front are the singe (soft brown) and the burnt rim (brown-black);
// a colour matrix ages the paper first (browner, less contrast). Only four
// attributes change per frame; the noise is never recomputed.
//   full:  ageing, singe, rim     low: the ragged threshold alone
const SVG = 'http://www.w3.org/2000/svg';
const SLOPE = 34;
const RIM = 0.03;
const SINGE = 0.08;

const node = (tag, attrs = {}, ...children) => {
  const n = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  n.append(...children);
  return n;
};

// Identity → aged (sepia-leaning, flatter). `k` 0…1.
export function ageMatrix(k) {
  const id = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0];
  // Rows R, G, B, A of [r g b a offset]: a warm sepia, a little darker and flatter.
  const aged = [
    0.55, 0.35, 0.08, 0, 0.04,
    0.3, 0.52, 0.1, 0, 0.03,
    0.2, 0.3, 0.28, 0, 0.02,
    0, 0, 0, 1, 0,
  ];
  return id.map((v, i) => +(v + (aged[i] - v) * k).toFixed(4)).join(' ');
}

// The intercept that puts a ramp of `slope` at `t`.
export const at = (slope, t) => +(-slope * t).toFixed(4);

// The canvas → PNG of a map, alpha only. Browser only; tests pass their own.
export function mapImage(map) {
  const canvas = document.createElement('canvas');
  canvas.width = map.cols;
  canvas.height = map.rows;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(map.cols, map.rows);
  for (let i = 0; i < map.values.length; i++) img.data[i * 4 + 3] = Math.round(map.values[i] * 255);
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

export function dustFilter({ id, width, height, href, low = false }) {
  const pad = 24;
  const ramp = (result, slope, t) => {
    const fn = node('feFuncA', { type: 'linear', slope, intercept: at(slope, t) });
    return { el: node('feComponentTransfer', { in: 'map', result }, fn), fn };
  };
  const keep = ramp('keep', SLOPE, 0);
  const core = ramp('core', SLOPE, RIM);
  const singe = ramp('singe', SLOPE / 2, SINGE);
  const age = node('feColorMatrix', { in: 'SourceGraphic', type: 'matrix', values: ageMatrix(0), result: 'aged' });
  const parts = [
    node('feImage', { href, x: 0, y: 0, width, height, preserveAspectRatio: 'none', result: 'map' }),
    keep.el,
  ];
  if (low) parts.push(node('feComposite', { in: 'SourceGraphic', in2: 'keep', operator: 'in' }));
  else {
    parts.push(age, core.el, singe.el,
      node('feComposite', { in: 'aged', in2: 'keep', operator: 'in', result: 'paper' }),
      // Bands only where the paper itself is (not its transparent corners).
      node('feComposite', { in: 'keep', in2: 'singe', operator: 'out', result: 'singeAll' }),
      node('feComposite', { in: 'singeAll', in2: 'SourceAlpha', operator: 'in', result: 'singeBand' }),
      node('feFlood', { 'flood-color': '#5a2e12', 'flood-opacity': 0.5, result: 'brown' }),
      node('feComposite', { in: 'brown', in2: 'singeBand', operator: 'in', result: 'singed' }),
      node('feComposite', { in: 'keep', in2: 'core', operator: 'out', result: 'rimAll' }),
      node('feComposite', { in: 'rimAll', in2: 'SourceAlpha', operator: 'in', result: 'rimBand' }),
      node('feFlood', { 'flood-color': '#1c0c05', result: 'char' }),
      node('feComposite', { in: 'char', in2: 'rimBand', operator: 'in', result: 'rim' }),
      node('feMerge', {}, node('feMergeNode', { in: 'paper' }), node('feMergeNode', { in: 'singed' }), node('feMergeNode', { in: 'rim' })));
  }
  const filter = node('filter', {
    id, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB',
    x: -pad, y: -pad, width: width + 2 * pad, height: height + 2 * pad,
  }, ...parts);

  return {
    filter,
    // `t`: how far the front has gone (0…1, a little past to finish);
    // `aging`: 0…1 browning before the crumble starts.
    set(t, aging = 1) {
      keep.fn.setAttribute('intercept', at(SLOPE, t));
      if (low) return;
      core.fn.setAttribute('intercept', at(SLOPE, t + RIM));
      singe.fn.setAttribute('intercept', at(SLOPE / 2, t + SINGE));
      age.setAttribute('values', ageMatrix(aging));
    },
  };
}
