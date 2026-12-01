// Air text timing and the rearrange map. Pure, so the beats are
// unit-tested. A line reveals one word at a time; words come in groups with
// a short breath between groups (by default a group ends at . , ! ? or —).
// Reduced motion keeps every time and only shortens how a word forms.

export const REVEAL = Object.freeze({
  gap: 480, // ms between words in a group
  pause: 260, // extra breath between groups
  form: 900, // a word condensing out of the air
  last: 1200, // the last word takes longer to settle
  reducedForm: 400, // reduced motion: a soft fade
});

export const words = (text) => String(text).trim().split(/\s+/).filter(Boolean);

// Group sizes, from punctuation, e.g. 'YOU FOOL. THERE MIGHT…' → [2, …].
function groupsOf(list) {
  const sizes = [];
  let n = 0;
  for (const w of list) {
    n++;
    if (/[.,!?;:—]$/.test(w)) {
      sizes.push(n);
      n = 0;
    }
  }
  if (n) sizes.push(n);
  return sizes;
}

// When each word starts to form, how long it takes, and when the whole line
// has settled. `instant` (a Skip) shows every word at once in its place.
export function revealPlan(text, { groups, gap = REVEAL.gap, pause = REVEAL.pause, reduced = false, instant = false } = {}) {
  const list = words(text);
  const sizes = groups ?? groupsOf(list);
  const steps = [];
  let at = 0;
  let g = 0;
  let left = sizes[0] ?? list.length;
  list.forEach((word, index) => {
    const last = index === list.length - 1;
    const form = instant ? 0 : reduced ? REVEAL.reducedForm : last ? REVEAL.last : REVEAL.form;
    steps.push({ index, word, at: instant ? 0 : at, form });
    if (--left === 0 && !last) {
      g++;
      left = sizes[g] ?? Infinity;
      at += pause;
    }
    at += gap;
  });
  const end = steps.at(-1);
  return { steps, settled: end ? end.at + end.form : 0 };
}

const glyphKey = (c) => (/[.!?,;:]/.test(c) ? '.' : c.toLowerCase());

// Which source glyph becomes which target glyph when a line regroups into
// another (S02: the seven words → YOU. COWARD!). Glyphs are the non-space
// characters. Each target takes the nearest unused source glyph with the
// same letter (any punctuation matches any punctuation), else the nearest
// unused glyph; every other source glyph merges into the target nearest its
// own place and dissolves there. Returns one entry per source glyph and the
// targets no glyph could reach (they simply fade in).
export function rearrangePlan(from, to) {
  const src = [...from].filter((c) => c.trim());
  const dst = [...to].filter((c) => c.trim());
  const place = (i, n) => (n > 1 ? i / (n - 1) : 0.5);
  const moves = src.map((char, i) => ({ from: i, char, to: -1, role: 'merge' }));
  const orphans = [];
  const used = new Set();
  const nearest = (j, ok) => {
    let best = -1;
    let gap = Infinity;
    src.forEach((c, i) => {
      if (used.has(i) || !ok(c)) return;
      const d = Math.abs(place(i, src.length) - place(j, dst.length));
      if (d < gap) [best, gap] = [i, d];
    });
    return best;
  };
  const take = (j, i) => {
    used.add(i);
    Object.assign(moves[i], { to: j, role: 'become' });
  };
  // Same letter first, then any punctuation for punctuation, then anything,
  // so a stand-in never steals a real match. Within a pass the closest pair
  // goes first (`!` at the end takes the `?` at the end, not `.`).
  let open = dst.map((_, j) => j);
  const passes = [(a, b) => a.toLowerCase() === b.toLowerCase(), (a, b) => glyphKey(a) === glyphKey(b), () => true];
  for (const same of passes) {
    for (;;) {
      let best = null;
      for (const j of open) {
        const i = nearest(j, (c) => same(c, dst[j]));
        if (i < 0) continue;
        const d = Math.abs(place(i, src.length) - place(j, dst.length));
        if (!best || d < best.d) best = { i, j, d };
      }
      if (!best) break;
      take(best.j, best.i);
      open = open.filter((j) => j !== best.j);
    }
  }
  orphans.push(...open);
  for (const m of moves) {
    if (m.role === 'merge') m.to = Math.round(place(m.from, src.length) * (dst.length - 1));
  }
  return { moves, orphans, targets: dst };
}
