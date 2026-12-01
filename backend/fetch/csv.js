// A small RFC 4180 CSV reader for sources that publish CSV (the Big Mac
// data): quoted fields, doubled quotes, CRLF or LF. The first line names the
// columns; every row becomes an object of strings. A row with the wrong
// number of fields or an unclosed quote throws, so the client reports the
// response as malformed.
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (c === '"') {
        quoted = false;
      } else {
        field += c;
      }
    } else if (c === '"' && field === '') {
      quoted = true;
    } else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += c;
    }
  }
  if (quoted) throw new Error('csv: unclosed quote');
  if (field !== '' || row.length) rows.push([...row, field]);

  const [header, ...body] = rows.filter((r) => r.length > 1 || r[0] !== '');
  if (!header) throw new Error('csv: no header');
  return body.map((r, n) => {
    if (r.length !== header.length) throw new Error(`csv: row ${n + 2} has ${r.length} fields, not ${header.length}`);
    return Object.fromEntries(header.map((name, k) => [name, r[k]]));
  });
}
