// Adds <link rel="modulepreload"> for the page's whole static module graph
// (tools/module-graph.mjs) to the built page's head, after the import map,
// so a slow network fetches every module in one round instead of one round
// per import level. The links are plain markup: script-src 'self' covers
// them, and the CSP's inline-script hashes do not change.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { moduleGraph } from './module-graph.mjs';

const MAP = /<script type="importmap">([\s\S]*?)<\/script>/;

// The page's module entries (<script type="module" src>), as site paths.
export function moduleEntries(html) {
  return [...html.matchAll(/<script\b(?=[^>]*\btype="module")[^>]*\bsrc="([^"]+)"[^>]*>/g)]
    .map((m) => new URL(m[1], 'https://site.invalid/').pathname);
}

export function importMap(html) {
  const map = html.match(MAP);
  return map ? JSON.parse(map[1]).imports ?? {} : {};
}

// The modules to preload for a page at the root of `dir`, in dependency order.
export function preloadModules(html, dir) {
  const read = (path) => readFileSync(join(dir, path), 'utf8');
  return moduleGraph(moduleEntries(html), read, importMap(html));
}

// The page with one modulepreload link per module, at the end of the head
// (after the import map: a module fetched before it would ignore the map).
export function withModulePreload(html, dir) {
  const links = preloadModules(html, dir).map((path) => `  <link rel="modulepreload" href=".${path}">\n`);
  if (!html.includes('</head>')) throw new Error('page has no </head>');
  return html.replace('</head>', `${links.join('')}</head>`);
}
