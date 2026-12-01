// Reported UFO sightings from Wikipedia's lists (mystery pin): the
// rows of every table in "List of reported UFO sightings" and "List of
// reported UFO sightings in the United States". A row is { date, name,
// link, place, text }: its date (ISO, at the precision given), its name
// (plain), the article its name links (or null), where it was, and the
// description. Columns are found by the table's header, so the two lists'
// different orders both read. No I/O here.
import { isoDate, plainText } from '../wiki/wikitext.js';

export const UFO_LISTS = ['List of reported UFO sightings', 'List of reported UFO sightings in the United States'];

const COLUMNS = { date: /^date$/i, name: /^(name|main article)$/i, place: /^(location|city)$/i, region: /^state$/i, text: /^description$/i };
const pad = (n) => String(n).padStart(2, '0');

// The header cells of a table: "! a !! b" or one "!" line each.
function headerOf(lines) {
  return lines.filter((l) => l.startsWith('!')).flatMap((l) => l.slice(1).split('!!'))
    .map((cell) => plainText(cell.includes('|') && !cell.includes('[[') ? cell.slice(cell.lastIndexOf('|') + 1) : cell));
}

// A row's cells: each "|" line starts one; continuation lines join the last.
function cellsOf(lines) {
  const cells = [];
  for (const line of lines) {
    if (line.startsWith('|') && !line.startsWith('|-') && !line.startsWith('|}')) cells.push(line.slice(1));
    else if (cells.length) cells[cells.length - 1] += `\n${line}`;
  }
  return cells;
}

// "1969-<wbr>01-06", "1950-03-15 to 1950-03-18", "June 21, 1947", "July 1947":
// the first date, as YYYY-MM-DD, YYYY-MM or YYYY. Null when none reads.
export function rowDate(cell) {
  const text = plainText(cell.replace(/<wbr\s*\/?>/gi, ''));
  const iso = /^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?(?!\d)/.exec(text);
  if (iso) {
    const [, y, m, d] = iso;
    if (m && (Number(m) < 1 || Number(m) > 12)) return y;
    if (d && (Number(d) < 1 || Number(d) > 31)) return `${y}-${pad(m)}`;
    return [y, m && pad(m), d && pad(d)].filter(Boolean).join('-');
  }
  return isoDate(text);
}

// The article a name cell links, when the cell is just that link to a whole
// article (a link to a section of a wider page is not the sighting's own).
function linkOf(cell) {
  const m = /^\s*\[\[([^\]|#]+)(?:\|[^\]]*)?\]\]\s*$/.exec(unwrap(cell));
  return m ? m[1].trim() : null;
}

// "{{nowrap|[[Washington (state)|Washington]]}}" keeps its link whole, and a
// hidden sort key ("<span style="display:none">Europe</span>") goes.
const unwrap = (cell) => cell
  .replace(/\{\{\s*(?:nowrap|nobr)\s*\|((?:[^{}]|\{\{[^{}]*\}\})*)\}\}/gi, '$1')
  .replace(/<span[^>]*display:\s*none[^>]*>[\s\S]*?<\/span>/gi, '');
const cellText = (cell) => plainText(unwrap(cell ?? ''));

// Every table row of one list page's wikitext.
export function parseUfoList(wikitext) {
  const rows = [];
  for (const [table] of String(wikitext).matchAll(/^\{\|[\s\S]*?^\|\}/gm)) {
    const blocks = table.split(/^\|-.*$/m).map((b) => b.split('\n').filter((l) => l.trim() && !l.startsWith('{|')));
    const header = headerOf(blocks.flat());
    const col = Object.fromEntries(Object.entries(COLUMNS).map(([k, re]) => [k, header.findIndex((h) => re.test(h))]));
    if (col.date < 0 || col.name < 0 || col.text < 0) continue;
    for (const block of blocks) {
      if (block.some((l) => l.startsWith('!'))) continue;
      const cells = cellsOf(block);
      if (cells.length < header.length - 1) continue;
      const date = rowDate(unwrap(cells[col.date] ?? ''));
      const name = cellText(cells[col.name]);
      const text = cellText(cells[col.text]);
      if (!date || !name || !text) continue;
      const place = [col.place, col.region].filter((i) => i >= 0).map((i) => cellText(cells[i])).filter(Boolean).join(', ');
      rows.push({ date, name, link: linkOf(cells[col.name] ?? ''), place, text });
    }
  }
  return rows;
}
