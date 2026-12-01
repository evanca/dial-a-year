// Data text is written with textContent, never parsed as HTML.
// This scans every .js,
// .mjs and .html file under src/ and app/ and fails on any HTML
// sink outside ALLOW. Strict on purpose: comments and strings count too,
// because telling them apart robustly needs a real JS parser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(import.meta.dirname, '../..');
const SCANNED = ['src', 'app'];
const EXTENSIONS = /\.(m?js|html)$/;

// Each entry: { file: 'src/x.js', sink: 'innerHTML', why: '...' }. Prefer
// DOM building over adding one, even for a fixed string.
const ALLOW = [];

const SINKS = [
  ['innerHTML', /\binnerHTML\b/],
  ['outerHTML', /\bouterHTML\b/],
  ['insertAdjacentHTML', /\binsertAdjacentHTML\b/],
  ['document.write', /\bdocument\s*(?:\.\s*write(?:ln)?\b|\[\s*['"`]write)/],
];

export function findSinks(text) {
  const hits = [];
  text.split('\n').forEach((line, i) => {
    for (const [sink, pattern] of SINKS) {
      if (pattern.test(line)) hits.push({ line: i + 1, sink });
    }
  });
  return hits;
}

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (EXTENSIONS.test(entry.name)) yield path;
  }
}

test('the detector catches every sink form', () => {
  const cases = [
    'el.innerHTML = x;',
    'el.innerHTML += x;',
    "el['innerHTML'] = x;",
    'el.outerHTML = x;',
    "el.insertAdjacentHTML('beforeend', x);",
    'document.write(x);',
    'document.writeln(x);',
    "document['write'](x);",
    '// el.innerHTML = x',
    '<script>document.body.innerHTML = x</script>',
  ];
  for (const line of cases) assert.equal(findSinks(line).length, 1, line);
});

test('the detector ignores safe look-alikes', () => {
  const cases = ['el.textContent = x;', 'el.innerText = x;', 'writer.write(x);', 'myinnerHTMLish = 1;'];
  for (const line of cases) assert.deepEqual(findSinks(line), [], line);
});

test('src/ and app/ write no HTML outside the allowlist', () => {
  const found = [];
  for (const dir of SCANNED) {
    for (const path of walk(join(ROOT, dir))) {
      const file = relative(ROOT, path);
      for (const hit of findSinks(readFileSync(path, 'utf8'))) {
        if (!ALLOW.some((a) => a.file === file && a.sink === hit.sink)) found.push(`${file}:${hit.line} ${hit.sink}`);
      }
    }
  }
  assert.deepEqual(found, [], `Use textContent or DOM calls instead:\n${found.join('\n')}`);
});

test('every allowlist entry still matches a sink', () => {
  for (const { file, sink, why } of ALLOW) {
    assert.ok(why, `${file}: say why ${sink} is allowed`);
    const hits = findSinks(readFileSync(join(ROOT, file), 'utf8'));
    assert.ok(hits.some((h) => h.sink === sink), `${file}: stale allowlist entry for ${sink}`);
  }
});
