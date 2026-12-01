// The game page at the site root. The source page lives in
// app/main/ and links its files relative to that folder; the
// build writes a copy at dist/index.html with every link rewritten for `/`,
// and puts a small redirect page at the old address, so old links (with
// their ?year= and other params) still reach the game.
export const PAGE_DIR = 'app/main';
export const HOME = '/';
export const OLD_HOME = `/${PAGE_DIR}/`;

// A link from the source page, rewritten for a page at the site root whose
// files sit under `base` (the build's /_v/<hash>/ directory,
// tools/hashed-assets.mjs). `../../x` (the repo root) becomes `<base>x`; a
// link into the page's own folder gets the folder in front. Absolute, scheme
// and fragment links stay.
export function rootLink(ref, base = './') {
  if (/^([a-z][a-z0-9+.-]*:|\/|#)/i.test(ref)) return ref;
  if (ref.startsWith('../../')) return `${base}${ref.slice(6)}`;
  return `${base}${PAGE_DIR}/${ref.replace(/^\.\//, '')}`;
}

// The source page's HTML, with its src/href attributes and import map
// entries pointed at the same files from `/`.
export function rootPage(html, base = './') {
  return html
    .replace(/\b(src|href)="([^"]+)"/g, (_, attr, ref) => `${attr}="${rootLink(ref, base)}"`)
    .replace(/(<script type="importmap">)([\s\S]*?)(<\/script>)/, (_, open, map, close) =>
      `${open}${map.replace(/"(\.\.?\/[^"]*)"/g, (__, ref) => `"${rootLink(ref, base)}"`)}${close}`);
}

// The page left at the old address. It has no inline script (the CSP allows
// none but the root page's import map): its src/to-root.js, under `assets`
// (the absolute /_v/<hash>/ directory in the build), replaces the address
// with `/` plus the same query and hash. Without scripts the refresh still
// reaches the game, without the query.
export function oldHomePage(assets = '/') {
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <title>Dial a Year</title>',
    '  <meta name="robots" content="noindex">',
    '  <link rel="canonical" href="/">',
    `  <script src="${assets}src/scene/to-root.js"></script>`,
    '  <noscript><meta http-equiv="refresh" content="0; url=/"></noscript>',
    '</head>',
    '<body>',
    '  <p><a href="/">Dial a Year has moved to the home page.</a></p>',
    '</body>',
    '</html>',
    '',
  ].join('\n');
}
