// Where an object lands on the board:
// rotation, offset, pin colour and generated art all come from the artifact
// id, so a given artifact always looks and lands the same way.

export function hash(text) {
  let n = 2166136261;
  for (const ch of String(text)) n = Math.imul(n ^ ch.codePointAt(0), 16777619);
  return n >>> 0;
}

export const PIN_COLORS = ['#ec5109', '#c8301e', '#6b3fb0', '#efe3c6', '#557cba'];

// CSS custom properties for one object: --i stagger slot, --r rotation,
// --dx/--dy offset, --pin colour.
export function scatter(seed, slot) {
  const n = hash(seed);
  return {
    '--i': String(slot),
    '--r': `${(((n % 9) - 4) * 1.15).toFixed(2)}deg`,
    '--dx': `${((n >>> 4) % 13) - 6}px`,
    '--dy': `${((n >>> 8) % 15) - 4}px`,
    '--pin': PIN_COLORS[(n >>> 12) % PIN_COLORS.length],
  };
}

export const SLEEVE_ART = ['sunburst', 'stripes', 'halftone', 'grid', 'moon'];
export const SLEEVE_INKS = [
  ['#ec5109', '#2b2356'], ['#eb38d3', '#180704'], ['#ffb066', '#7a2905'],
  ['#557cba', '#151313'], ['#efe3c6', '#7a1410'], ['#343a83', '#ffb066'],
];

export function sleeveArt(id) {
  const n = hash(id);
  const [ink, ground] = SLEEVE_INKS[n % SLEEVE_INKS.length];
  return { pattern: SLEEVE_ART[(n >>> 3) % SLEEVE_ART.length], ink, ground };
}

// VHS night-sky hue, 270°–342°.
export const vhsHue = (id) => `${(hash(id) % 5) * 18 + 270}deg`;
