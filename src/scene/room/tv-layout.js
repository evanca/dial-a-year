// The pure parts of the TV's whisper line (tv-text.js), testable without three.

// Words in lines no wider than `max`, measured by `measure(text)`.
export function wrapLines(text, max, measure) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next) > max) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

// How tall one canvas letter is on the page, in CSS px, when the screen's
// glass is `screenPx` tall there and a letter is `fontShare` of the canvas.
export const letterPx = (screenPx, fontShare) => screenPx * fontShare;
