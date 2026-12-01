// A card's summary from a list row's description or an article's lead: its
// first sentences, not cut inside "a.m.", "U.S." or "Capt.". No I/O here.
const ABBR = /(?:\b[A-Za-z]|\b(?:Mr|Mrs|Ms|Dr|St|Jr|Sr|Lt|Col|Gen|Capt|Sgt|Cpl|No|approx|ca|vs|Mt|Ft|Inc|Co))$/;
const BREAK = /[.!?]["”’')\]]*\s+(?=["“‘(]?[A-Z0-9])/g;

export function sentences(text, n = 2) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  const out = [];
  let start = 0;
  for (const m of s.matchAll(BREAK)) {
    if (m[0][0] === '.' && ABBR.test(s.slice(start, m.index))) continue;
    out.push(s.slice(start, m.index + m[0].trimEnd().length));
    start = m.index + m[0].length;
    if (out.length === n) return out.join(' ');
  }
  out.push(s.slice(start));
  return out.filter(Boolean).slice(0, n).join(' ');
}
