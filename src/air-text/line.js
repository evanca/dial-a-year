// An air line's DOM: real text, one span per glyph so each can move,
// and a visually hidden mirror that a screen reader reads instead. The
// glyphs are aria-hidden; the mirror holds exactly the words revealed so
// far, in order. textContent only.
//
// <p class="air-line …" id>
//   <span class="air-mirror">Will You</span>
//   <span class="air-glyphs" aria-hidden="true">
//     <span class="air-word"><span class="air-glyph">W</span>…</span> …
import { el } from '../ui/dom.js';
import { words as split } from './plan.js';

export function buildLine(text, { id, className = '' } = {}) {
  const list = split(text);
  const mirror = el('span', { className: 'air-mirror' });
  const glyphBox = el('span', { className: 'air-glyphs', 'aria-hidden': 'true' });
  const words = list.map((word, i) => {
    const glyphs = [...word].map((c) => el('span', { className: 'air-glyph', text: c }));
    const node = el('span', { className: 'air-word' }, ...glyphs);
    node.style.visibility = 'hidden';
    node.style.setProperty?.('--i', String(i));
    if (i) glyphBox.append(' ');
    glyphBox.append(node);
    return { word, node, glyphs, shown: false };
  });
  const node = el('p', { className: `air-line ${className}`.trim() }, mirror, glyphBox);
  if (id) node.id = id;

  return {
    node,
    text: list.join(' '),
    words,
    glyphs: words.flatMap((w) => w.glyphs),
    get mirrorText() {
      return mirror.textContent;
    },
    // Marks word i shown and rewrites the mirror from every shown word.
    show(i) {
      const w = words[i];
      if (!w || w.shown) return null;
      w.shown = true;
      w.node.style.visibility = '';
      mirror.textContent = words.filter((x) => x.shown).map((x) => x.word).join(' ');
      return w;
    },
  };
}

// Viewport boxes (the field's coordinates), or null without layout.
export const boxOf = (node) => {
  const r = node.getBoundingClientRect?.();
  return r && (r.width || r.height) ? r : null;
};
export const centre = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
// A point somewhere on the glyph box, biased toward its ink (middle band).
export const inside = (r, rand) => ({ x: r.left + rand() * r.width, y: r.top + r.height * (0.25 + rand() * 0.55) });
