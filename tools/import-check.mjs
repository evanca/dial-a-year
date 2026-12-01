// Import-boundary check.
// Rule: src/scene/ is the 3D render entry layer; no other src/ module may
// import from it (static or dynamic). src/scene/ may import every other
// src/ module.
//
// Run: node tools/import-check.mjs
// Exit 0: no violations. Exit 1: violations found (printed to stderr).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { staticImports, resolveSpecifier } from './module-graph.mjs';

// Dynamic import() calls with a string literal: import('./x.js').
// Matches import('./x'), import("./x"), with optional surrounding whitespace.
function dynamicImports(source) {
  const found = [];
  const re = /\bimport\s*\(\s*(['"])([^'"]+)\1\s*\)/gm;
  for (const m of source.matchAll(re)) found.push(m[2]);
  return found;
}

// Every .js file under srcDir that is NOT inside src/scene/.
// site paths use /src/ as the base so resolveSpecifier works correctly.
function* nonSceneFiles(dir, rel = '') {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const name = entry.name;
    const relPath = rel ? `${rel}/${name}` : name;
    if (entry.isDirectory()) {
      if (relPath === 'scene') continue; // skip the render layer itself
      yield* nonSceneFiles(join(dir, name), relPath);
    } else if (name.endsWith('.js')) {
      yield { abs: join(dir, name), site: `/src/${relPath}` };
    }
  }
}

// Check import boundaries in srcDir. Returns { failed, errors } where
// errors is an array of human-readable message strings.
//
// An unresolvable relative import is itself a failure: the check cannot
// prove the boundary holds for that import.
export function checkBoundaries(srcDir) {
  const errors = [];
  for (const { abs, site } of nonSceneFiles(srcDir)) {
    let source;
    try { source = readFileSync(abs, 'utf8'); } catch { continue; }
    const specs = [...staticImports(source), ...dynamicImports(source)];
    for (const spec of specs) {
      if (!spec.startsWith('.')) continue;
      let resolved;
      try {
        resolved = resolveSpecifier(spec, site);
      } catch (e) {
        errors.push(`${site}: unresolvable relative import '${spec}': ${e.message}`);
        continue;
      }
      if (resolved.startsWith('/src/scene/')) {
        errors.push(`${site} imports ${resolved} (scene boundary)`);
      }
    }
  }
  return { failed: errors.length > 0, errors };
}

// CLI entry point.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const { failed, errors } = checkBoundaries(join(root, 'src'));
  for (const e of errors) process.stderr.write(`import-check: ${e}\n`);
  if (failed) {
    process.stderr.write('import-check: FAILED — src/scene/ must not be imported from outside it\n');
    process.exit(1);
  } else {
    process.stdout.write('import-check: passed\n');
  }
}
