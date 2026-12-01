// Test helper, run with --experimental-vm-modules: prints the static import
// specifiers V8 itself finds in each module, as JSON { path: [specifiers] },
// so modulepreload.test.js can check tools/module-graph.mjs against a real
// parser. Usage: node --experimental-vm-modules v8-imports.mjs <dir> <path>...
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SourceTextModule } from 'node:vm';

const [dir, ...paths] = process.argv.slice(2);
const out = {};
for (const path of paths) {
  const module = new SourceTextModule(readFileSync(join(dir, path), 'utf8'), { identifier: path });
  out[path] = module.moduleRequests.map((r) => r.specifier);
}
process.stdout.write(JSON.stringify(out));
