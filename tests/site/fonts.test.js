// The game page loads its fonts, styles and scripts from the site only,
// and every bundled font file ships with its licence text beside it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SERVED } from '../../tools/build-site.mjs';
import { FACES } from '../../src/tunnel/fonts.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const page = join(root, 'app/main/index.html');
const fontsDir = join(root, 'public/assets/fonts');
const read = (path) => readFileSync(path, 'utf8');
const served = (path) => SERVED.some((dir) => !relative(join(root, dir), path).startsWith('..'));
const outside = (ref) => /^(https?:)?\/\//i.test(ref);

// Stylesheets the page links, and the url()s and @imports inside them.
function stylesheetRefs() {
  const html = read(page);
  const sheets = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)].map((m) => resolve(dirname(page), m[1]));
  return sheets.map((path) => {
    const css = read(path);
    const refs = [...css.matchAll(/@import\s+(?:url\()?["']?([^"')\s;]+)|url\(\s*["']?([^"')]+)/g)].map((m) => m[1] ?? m[2]);
    return { path, refs };
  });
}

function fontFaces() {
  const css = read(join(fontsDir, 'fonts.css'));
  return [...css.matchAll(/@font-face\s*{([^}]*)}/g)].map(([, body]) => ({
    family: body.match(/font-family:\s*"([^"]+)"/)[1],
    weight: body.match(/font-weight:\s*(\d+)/)[1],
    display: body.match(/font-display:\s*(\w+)/)?.[1],
    src: body.match(/url\("([^"]+)"\)/)[1],
  }));
}

test('the game page loads every link, script and stylesheet from the site', () => {
  const html = read(page);
  // The canonical link names the page's own public address; it loads nothing.
  const refs = [...html.matchAll(/<(?:link|script|img)\b(?![^>]*rel="canonical")[^>]*\s(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(refs.length > 10);
  for (const ref of refs) {
    assert.ok(!outside(ref), `${ref} is outside the site`);
    assert.ok(served(ref.startsWith('/') ? join(root, ref) : resolve(dirname(page), ref)), `${ref} is not deployed`);
  }
  assert.doesNotMatch(html, /rel="preconnect"/);
});

test('no stylesheet the page links imports or loads anything from outside the site', () => {
  const sheets = stylesheetRefs();
  assert.ok(sheets.some(({ path }) => path.endsWith('public/assets/fonts/fonts.css')), 'the page links fonts.css');
  for (const { path, refs } of sheets) {
    for (const ref of refs.filter((r) => !r.startsWith('data:'))) {
      assert.ok(!outside(ref), `${relative(root, path)} loads ${ref}`);
      assert.ok(existsSync(resolve(dirname(path), ref)), `${relative(root, path)}: ${ref} is missing`);
    }
  }
});

test('no served file mentions Google Fonts', () => {
  for (const dir of SERVED.filter((d) => !['data', 'media'].includes(d))) {
    for (const entry of readdirSync(join(root, dir), { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !/\.(html|css|js|mjs)$/.test(entry.name)) continue;
      const path = join(entry.parentPath, entry.name);
      assert.doesNotMatch(read(path), /fonts\.(googleapis|gstatic)\.com/, relative(root, path));
    }
  }
});

test('every face the game draws or styles with has a self-hosted @font-face, shown with display block', () => {
  const faces = fontFaces();
  const has = (family, weight) => faces.some((f) => f.family === family && f.weight === weight);
  const main = read(join(root, 'src/scene/main.js')).match(/const FONTS = \[([^\]]*)\]/)[1];
  const wanted = [...FACES, ...main.matchAll(/'([^']+)'/g).map((m) => m[1])];
  for (const face of wanted) {
    const [, weight = '400', family] = face.match(/^(?:(\d{3}) )?\d+px "([^"]+)"/);
    // The browser picks the nearest weight; 600 Courier Prime resolves to 700.
    assert.ok(has(family, weight) || (family === 'Courier Prime' && has(family, '700')), face);
  }
  for (const face of faces) {
    assert.equal(face.display, 'block', face.family);
    assert.ok(existsSync(join(fontsDir, face.src)), face.src);
  }
});

// A stack that leads with a named face must reach a self-hosted one before
// the system fonts, or the page never draws in the game's own type.
// Stacks led by a system face (Georgia, …) are deliberate and skipped.
test('every font stack led by a named face includes a self-hosted face', () => {
  const hosted = new Set(fontFaces().map((f) => f.family));
  const sheets = stylesheetRefs().filter(({ path }) => !path.endsWith('fonts.css'));
  const checked = [];
  for (const { path } of sheets) {
    const css = read(path);
    for (const [, value] of css.matchAll(/(?:^|[;{\s])(?:font|font-family|--[\w-]*font[\w-]*)\s*:\s*([^;{}]+)/g)) {
      const head = value.replace(/\([^)]*\)/g, '').split('"')[0];
      if (!value.includes('"') || head.includes(',')) continue;
      const families = [...value.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
      checked.push(relative(root, path));
      assert.ok(families.some((f) => hosted.has(f)), `${relative(root, path)}: ${value.trim()} has no self-hosted face`);
    }
  }
  for (const file of ['src/board/board.css', 'app/main/artifact-panel.css', 'src/tunnel/tunnel.css']) {
    assert.ok(checked.includes(file), `${file} was not checked`);
  }
});

test('every font file has its licence text in the same folder, and assets/licenses.md lists it', () => {
  const licences = read(join(root, 'assets/licenses.md'));
  const files = readdirSync(fontsDir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.(woff2?|ttf|otf)$/.test(e.name));
  assert.ok(files.length >= 8);
  for (const file of files) {
    const dir = file.parentPath;
    const ofl = join(dir, 'OFL.txt');
    const apache = join(dir, 'LICENSE.txt');
    assert.ok(existsSync(ofl) || existsSync(apache), `${file.name} has no licence next to it`);
    if (existsSync(ofl)) assert.match(read(ofl), /SIL Open Font License, Version 1\.1/);
    if (existsSync(apache)) assert.match(read(apache), /Apache License\s+Version 2\.0/);
    assert.ok(licences.includes(`public/assets/fonts/${relative(fontsDir, dir)}/`), `${relative(fontsDir, dir)} not in licenses.md`);
  }
});
