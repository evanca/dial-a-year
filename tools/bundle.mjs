// Bundles the built page's startup code and styles. A cold load used
// to fetch 319 modules and 41 stylesheets one file each; on a 4G round trip
// of 170 ms that kept the title card at about 3.8 s in the US.
//
// Code: esbuild bundles each entry in place, under /_v/<hash>/, so every
// address a page or a classic script uses (boot-gate.js, main.js, the
// year-data worker) stays the same. Code shared between entries and code
// behind import() goes into /_v/<hash>/chunks/. Whitespace is kept, one
// statement per line, so tools/module-graph.mjs still reads the static
// imports for the modulepreload links. `import.meta.url` in a source module
// becomes that module's own site address, so new URL('…', import.meta.url)
// finds the same file as before, wherever the module's code now sits.
//
// Styles: the page's stylesheets, in their order, become one file; each
// url() is rewritten for the new file's folder.
import { build, transformSync, version } from 'esbuild';
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, posix, relative, sep } from 'node:path';
import { resolveSpecifier } from './module-graph.mjs';
import { importMap, moduleEntries } from './preload-links.mjs';

const SITE = 'https://site.invalid/';
export const STYLES = 'styles.css';
export const CHUNKS = 'chunks';
// Changes to these change the bundles, so they go into the build hash.
export const BUNDLER = `esbuild ${version}`;

const sitePath = (out, file) => `/${relative(out, file).split(sep).join('/')}`;

// Bundles `entries` (site paths) of the built site in `out`, each in place.
// `html` is the built root page: its import map resolves `three`.
export async function bundleCode(folder, assets, entries, html) {
  // esbuild reports real paths; a symlinked folder (macOS /tmp, /var) would
  // make sitePath() climb out of it.
  const out = realpathSync(folder);
  const imports = importMap(html);
  const dir = join(out, assets);
  const site = {
    name: 'site',
    setup(build) {
      build.onResolve({ filter: /^[^./]/ }, ({ path, importer }) => ({
        path: join(out, resolveSpecifier(path, sitePath(out, importer), imports)),
      }));
      build.onLoad({ filter: /\.m?js$/ }, ({ path }) => {
        const source = readFileSync(path, 'utf8');
        const self = `new URL(${JSON.stringify(sitePath(out, path))}, location.href).href`;
        return { contents: source.replaceAll('import.meta.url', self), loader: 'js' };
      });
    },
  };
  await build({
    entryPoints: entries.map((path) => join(out, path)),
    outdir: dir,
    outbase: dir,
    entryNames: '[dir]/[name]',
    chunkNames: `${CHUNKS}/[name]-[hash]`,
    allowOverwrite: true,
    // Paths in esbuild's file comments are relative to this: the same for any out folder.
    absWorkingDir: out,
    bundle: true,
    splitting: true,
    format: 'esm',
    minifySyntax: true,
    minifyIdentifiers: true,
    logLevel: 'error',
    plugins: [site],
  });
}

// The page's <link rel="stylesheet"> files joined into one at
// <assets>/styles.css, with one link in place of the first; returns the page.
export function bundleStyles(out, assets, html) {
  const link = /^ *<link rel="stylesheet" href="([^"]+)">\n/gm;
  const target = `/${assets}/${STYLES}`;
  const css = [...html.matchAll(link)].map(([, href]) => {
    const from = new URL(href, SITE).pathname;
    return readFileSync(join(out, from), 'utf8').replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (whole, q, ref) => {
      if (/^([a-z][a-z0-9+.-]*:|\/|#)/i.test(ref)) return whole;
      const file = new URL(ref, new URL(from, SITE)).pathname;
      return `url("${posix.relative(posix.dirname(target), file)}")`;
    });
  }).join('\n');
  if (!css) return html;
  writeFileSync(join(out, target), transformSync(css, { loader: 'css', minify: true }).code);
  let first = true;
  return html.replace(link, () => (first ? ((first = false), `  <link rel="stylesheet" href=".${target}">\n`) : ''));
}

// The page's module entries plus the year-data worker, which a module starts
// with new Worker(new URL('./worker.js', import.meta.url)).
export const bundleEntries = (html, assets) => [...moduleEntries(html), `/${assets}/src/year-data/worker.js`];
