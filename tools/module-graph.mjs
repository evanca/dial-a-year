// The game's static ES module graph, for <link rel="modulepreload"> in the
// built page. Without the links, a browser
// finds each import level only after the level above has arrived, one round
// trip per level; with them it asks for every module at once.
// Only static `import … from`, `import '…'` and `export … from` count:
// modules loaded later by dynamic import() stay out.
const SITE = 'https://site.invalid/';

// Specifiers of the static imports and re-exports in one module's source.
// Statements are matched from the start of a line, so comments and strings
// in the middle of code do not count.
export function staticImports(source) {
  const found = [];
  const from = /^[ \t]*(?:import|export)\b[^'"`;()=]*?\bfrom[ \t]*(['"])([^'"\n]+)\1/gm;
  const bare = /^[ \t]*import[ \t]*(['"])([^'"\n]+)\1/gm;
  for (const m of source.matchAll(from)) found.push({ at: m.index, spec: m[2] });
  for (const m of source.matchAll(bare)) found.push({ at: m.index, spec: m[2] });
  return found.sort((a, b) => a.at - b.at).map((f) => f.spec);
}

// Resolves a specifier the way the page's import map does: an exact entry,
// else the longest entry ending in "/" that prefixes it, else a URL relative
// to the importing module. Returns a site path such as "/src/a.js".
export function resolveSpecifier(spec, parentPath, imports = {}) {
  const prefix = Object.keys(imports)
    .filter((k) => k.endsWith('/') && spec.startsWith(k))
    .sort((a, b) => b.length - a.length)[0];
  let url;
  // Import-map targets resolve against the page (the root), others against the module.
  if (imports[spec] !== undefined) url = new URL(imports[spec], SITE);
  else if (prefix) url = new URL(imports[prefix] + spec.slice(prefix.length), SITE);
  else if (/^\.{0,2}\//.test(spec)) url = new URL(spec, new URL(parentPath, SITE));
  else throw new Error(`bare specifier "${spec}" is not in the import map`);
  if (url.origin !== new URL(SITE).origin) throw new Error(`"${spec}" leaves the site`);
  return url.pathname;
}

// Every module reachable from the entries, dependencies before the modules
// that import them, each once. read(path) returns a module's source.
export function moduleGraph(entries, read, imports = {}) {
  const order = [];
  const seen = new Set();
  const visit = (path) => {
    if (seen.has(path)) return;
    seen.add(path);
    for (const spec of staticImports(read(path))) visit(resolveSpecifier(spec, path, imports));
    order.push(path);
  };
  for (const entry of entries) visit(entry);
  return order;
}
